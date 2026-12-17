package com.locallink

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Handler
import android.os.Looper
import java.net.Inet4Address
import java.net.NetworkInterface

internal fun localAddresses(): List<String> = runCatching {
    NetworkInterface.getNetworkInterfaces().toList()
        .filter { it.isUp && !it.isLoopback && !it.name.startsWith("rmnet") }
        .sortedBy { if (it.name.startsWith("wlan") || it.name.startsWith("ap")) 0 else 1 }
        .flatMap { it.inetAddresses.toList() }
        .filterIsInstance<Inet4Address>().filter { it.isSiteLocalAddress }
        .mapNotNull { it.hostAddress }.distinct()
}.getOrDefault(emptyList())

// Each room or scan owns its callbacks. Old Android versions allow one resolution at a time.
@Suppress("DEPRECATION")
internal class Discovery(context: Context, val emit: (String, String) -> Unit) {
    private val manager = context.getSystemService(NsdManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private val type = "_locallink._tcp."
    private var advert: NsdManager.RegistrationListener? = null
    private var scan: NsdManager.DiscoveryListener? = null
    private val pending = ArrayDeque<NsdServiceInfo>()
    private val present = mutableSetOf<String>()
    private var resolving = false
    private var stopped = false

    fun publish(room: String, port: Int) {
        val listener = object : NsdManager.RegistrationListener {
            override fun onServiceRegistered(info: NsdServiceInfo) {
                main.post { if (stopped) runCatching { manager.unregisterService(this) } }
            }
            override fun onRegistrationFailed(info: NsdServiceInfo, error: Int) = unavailable()
            override fun onServiceUnregistered(info: NsdServiceInfo) = Unit
            override fun onUnregistrationFailed(info: NsdServiceInfo, error: Int) = Unit
        }
        advert = listener
        val service = NsdServiceInfo().apply {
            serviceType = type
            serviceName = "LocalLink-$room"
            setPort(port)
        }
        runCatching { manager.registerService(service, NsdManager.PROTOCOL_DNS_SD, listener) }
            .onFailure { unavailable() }
    }

    fun browse() {
        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(t: String) = Unit
            override fun onDiscoveryStopped(t: String) = Unit
            override fun onStartDiscoveryFailed(t: String, error: Int) = unavailable()
            override fun onStopDiscoveryFailed(t: String, error: Int) = Unit
            override fun onServiceFound(info: NsdServiceInfo) {
                main.post {
                    if (!stopped && info.serviceName.startsWith("LocalLink-") && present.add(info.serviceName)) {
                        pending.addLast(info)
                        resolveNext()
                    }
                }
            }
            override fun onServiceLost(info: NsdServiceInfo) {
                main.post {
                    present.remove(info.serviceName)
                    if (!stopped) emit("lost", info.serviceName)
                }
            }
        }
        scan = listener
        runCatching { manager.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, listener) }
            .onFailure { unavailable() }
    }

    private fun unavailable() {
        main.post { if (!stopped) emit("discoveryError", "") }
    }

    private fun resolveNext() {
        if (stopped || resolving || pending.isEmpty()) return
        resolving = true
        val next = pending.removeFirst()
        val listener = object : NsdManager.ResolveListener {
            override fun onResolveFailed(info: NsdServiceInfo, code: Int) {
                main.post { resolving = false; resolveNext() }
            }
            override fun onServiceResolved(info: NsdServiceInfo) {
                main.post {
                    val address = if (android.os.Build.VERSION.SDK_INT >= 34)
                        info.hostAddresses.firstOrNull { it is Inet4Address && it.isSiteLocalAddress }
                    else info.host
                    if (!stopped && present.contains(info.serviceName) && address is Inet4Address && address.isSiteLocalAddress) {
                        emit("found", "${info.serviceName}|${address.hostAddress}|${info.port}")
                    }
                    resolving = false
                    resolveNext()
                }
            }
        }
        runCatching { manager.resolveService(next, listener) }.onFailure { listener.onResolveFailed(next, -1) }
    }

    fun close() {
        stopped = true
        scan?.let { runCatching { manager.stopServiceDiscovery(it) } }
        advert?.let { runCatching { manager.unregisterService(it) } }
    }
}
