package com.locallink

import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.java_websocket.WebSocket
import org.java_websocket.client.WebSocketClient
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.handshake.ServerHandshake
import org.java_websocket.server.WebSocketServer
import java.net.InetSocketAddress
import java.net.URI
import java.util.UUID
import java.util.concurrent.Executors

class LinkPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = listOf(LinkModule(context))
    override fun createViewManagers(context: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

/** Main looper serializes lifecycle changes and callbacks from the network worker threads. */
class LinkModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
    private val main = Handler(Looper.getMainLooper())
    private val shutdown = Executors.newSingleThreadExecutor()
    private var session = 0
    private var discovery: Discovery? = null
    private var server: WebSocketServer? = null
    private var client: WebSocketClient? = null
    private var peer: WebSocket? = null
    private val audio = CallAudio(context) { emit("focus", it.toString()) }

    init { context.addLifecycleEventListener(this) }
    override fun getName() = "Link"
    @ReactMethod fun addListener(name: String) = Unit
    @ReactMethod fun removeListeners(count: Double) = Unit

    private fun emit(type: String, data: String = "") {
        if (context.hasActiveReactInstance()) context.emitDeviceEvent("LinkEvent", Arguments.createMap().apply {
            putString("type", type)
            putString("data", data)
            putInt("id", session)
        })
    }

    private fun begin(id: Int) {
        reset()
        session = id
        discovery = Discovery(context) { type, data -> if (session == id) emit(type, data) }
    }

    @ReactMethod fun browse(id: Int) {
        main.post { begin(id); discovery?.browse() }
    }

    @ReactMethod fun host(id: Int) {
        main.post {
            begin(id)
            val room = UUID.randomUUID().toString().take(8).uppercase()
            val listener = object : WebSocketServer(InetSocketAddress(8989), 1) {
                override fun onStart() {
                    main.post {
                        if (server !== this) return@post
                        discovery?.publish(room, port)
                        emit("hosting", "$room|${localAddresses().joinToString(", ")}|$port")
                    }
                }
                override fun onOpen(socket: WebSocket, hello: ClientHandshake) {
                    main.post {
                        if (server !== this || peer != null || hello.resourceDescriptor != "/link" ||
                            hello.getFieldValue("Origin").isNotEmpty() ||
                            socket.remoteSocketAddress?.address?.isSiteLocalAddress != true) {
                            socket.close(1008, "Unavailable")
                        } else if (socket.isOpen) {
                            peer = socket
                            emit("open")
                        }
                    }
                }
                override fun onMessage(socket: WebSocket, message: String) {
                    main.post { if (peer === socket) receive(socket, message) }
                }
                override fun onClose(socket: WebSocket, code: Int, reason: String, remote: Boolean) {
                    main.post { if (peer === socket) { peer = null; emit("closed") } }
                }
                override fun onError(socket: WebSocket?, error: Exception) {
                    main.post { if (socket == null && server === this) emit("error", "Could not start server. Try again.") }
                }
            }
            server = listener
            listener.isReuseAddr = true
            listener.connectionLostTimeout = 5
            listener.start()
        }
    }

    @ReactMethod fun connect(id: Int, ip: String, port: Int) {
        main.post {
            begin(id)
            val socket = object : WebSocketClient(URI("ws://$ip:$port/link"), org.java_websocket.drafts.Draft_6455(), emptyMap(), 5500) {
                override fun onOpen(handshake: ServerHandshake) {
                    main.post { if (client === this) { peer = this; emit("open") } else close() }
                }
                override fun onMessage(message: String) {
                    main.post { if (peer === this) receive(this, message) }
                }
                override fun onClose(code: Int, reason: String, remote: Boolean) {
                    main.post { if (client === this) { client = null; peer = null; emit("closed") } }
                }
                override fun onError(error: Exception) = Unit // onClose handles failures, including refused connections.
            }
            client = socket
            socket.connectionLostTimeout = 5
            socket.connect()
        }
    }

    private fun receive(socket: WebSocket, message: String) {
        if (message.length > 65536) socket.close(1009) else emit("message", message)
    }

    @ReactMethod fun send(id: Int, message: String) {
        main.post {
            if (session == id) runCatching { peer?.send(message) }.onFailure { peer?.close() }
        }
    }

    @ReactMethod fun drop(id: Int) {
        main.post { if (session == id) peer?.close() }
    }

    private fun media(enabled: Boolean) {
        val window = context.currentActivity?.window
        val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        if (enabled) {
            window?.addFlags(flag)
            runCatching { audio.start() }.onFailure { emit("focus", "false") }
        } else {
            window?.clearFlags(flag)
            runCatching { audio.stop() }
        }
    }

    @ReactMethod fun inCall(active: Boolean) { main.post { media(active) } }
    @ReactMethod fun stop() { main.post { reset() } }

    private fun reset() {
        session = -1
        media(false)
        discovery?.close()
        discovery = null
        peer?.close()
        peer = null
        client?.close()
        client = null
        server?.let { old -> shutdown.execute { runCatching { old.stop(500) } } }
        server = null
    }

    override fun onHostResume() {
        if (server != null) emit("addresses", localAddresses().joinToString(", "))
    }
    override fun onHostPause() = Unit
    override fun onHostDestroy() = reset()
    override fun invalidate() {
        context.removeLifecycleEventListener(this)
        main.post { reset(); shutdown.shutdown() }
        super.invalidate()
    }
}
