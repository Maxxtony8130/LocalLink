package com.locallink

import android.content.Context
import android.media.AudioManager
import android.media.AudioDeviceInfo

@Suppress("DEPRECATION")
internal class CallAudio(context: Context, val focus: (Boolean) -> Unit) {
    private val audio = context.getSystemService(AudioManager::class.java)
    private var oldMode = 0
    private var speaker = false
    private var active = false
    private val listener = AudioManager.OnAudioFocusChangeListener {
        if (active) focus(it > 0)
    }

    fun start() {
        if (active) return
        oldMode = audio.mode
        speaker = audio.isSpeakerphoneOn
        active = true
        val result = audio.requestAudioFocus(listener, AudioManager.STREAM_VOICE_CALL, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        audio.mode = AudioManager.MODE_IN_COMMUNICATION
        val headset = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any {
            it.type in listOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
        }
        if (!headset) audio.isSpeakerphoneOn = true
        if (result == AudioManager.AUDIOFOCUS_REQUEST_FAILED) focus(false)
    }

    fun stop() {
        if (!active) return
        active = false
        audio.abandonAudioFocus(listener)
        audio.isSpeakerphoneOn = speaker
        audio.mode = oldMode
    }
}
