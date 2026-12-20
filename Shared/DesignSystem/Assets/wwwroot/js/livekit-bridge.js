let activeRoom = null;
const attachedAudioElements = new Set();

export async function connectRoom(url, token) {
    await disconnectRoom();

    const { Room, RoomEvent, Track } = await import('https://cdn.jsdelivr.net/npm/livekit-client@2/+esm');
    const room = new Room({
        adaptiveStream: true,
        dynacast: true
    });

    room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
            const el = track.attach();
            el.autoplay = true;
            document.body.appendChild(el);
            attachedAudioElements.add(el);
        }
    });

    room.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => {
            el.remove();
            attachedAudioElements.delete(el);
        });
    });

    await room.connect(url, token);
    await room.localParticipant.setMicrophoneEnabled(true);
    activeRoom = room;
}

export async function setMicrophoneEnabled(enabled) {
    if (!activeRoom) return;
    await activeRoom.localParticipant.setMicrophoneEnabled(Boolean(enabled));
}

export async function disconnectRoom() {
    if (activeRoom) {
        await activeRoom.disconnect();
        activeRoom = null;
    }
    attachedAudioElements.forEach((el) => el.remove());
    attachedAudioElements.clear();
}
