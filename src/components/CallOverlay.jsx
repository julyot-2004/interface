
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';

import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Signal,
  LoaderCircle,
  Volume2,
  Wifi,
  AlertCircle
} from 'lucide-react';

import Avatar from './Avatar';
import api from '../lib/api';

// ==========================================
// FALLBACK ICE SERVERS
// Used only if Metered TURN is unavailable.
// ==========================================

const fallbackIceServers = [
  {
    urls: 'stun:stun.l.google.com:19302'
  },
  {
    urls: 'stun:stun1.l.google.com:19302'
  }
];

// ==========================================
// RINGTONE GENERATOR
// ==========================================

function playRingtoneBurst(
  context,
  oscillatorsRef,
  gainsRef,
  mode = 'incoming'
) {
  if (!context || context.state !== 'running') {
    return;
  }

  const now = context.currentTime;
  const outgoing = mode === 'outgoing';

  const duration = outgoing ? 1.85 : 0.92;

  const gain = context.createGain();

  // ========================================
  // OUTGOING: TELEPHONE RINGBACK
  // ========================================

  if (outgoing) {
    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
      0.12,
      now + 0.08
    );

    gain.gain.setValueAtTime(
      0.12,
      now + 1.60
    );

    gain.gain.linearRampToValueAtTime(
      0,
      now + 1.85
    );
  }

  // ========================================
  // INCOMING: TWO RINGTONE PULSES
  // ========================================

  else {
    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
      0.13,
      now + 0.04
    );

    gain.gain.setValueAtTime(
      0.13,
      now + 0.28
    );

    gain.gain.linearRampToValueAtTime(
      0,
      now + 0.36
    );

    gain.gain.setValueAtTime(
      0,
      now + 0.50
    );

    gain.gain.linearRampToValueAtTime(
      0.13,
      now + 0.54
    );

    gain.gain.setValueAtTime(
      0.13,
      now + 0.80
    );

    gain.gain.linearRampToValueAtTime(
      0,
      now + 0.92
    );
  }

  gain.connect(context.destination);

  gainsRef.current.add(gain);

  const frequencies = [440, 480];

  let remaining = frequencies.length;

  frequencies.forEach(frequency => {
    const oscillator = context.createOscillator();

    oscillator.type = 'sine';

    oscillator.frequency.setValueAtTime(
      frequency,
      now
    );

    oscillator.connect(gain);

    oscillatorsRef.current.add(oscillator);

    oscillator.onended = () => {
      oscillatorsRef.current.delete(oscillator);

      try {
        oscillator.disconnect();
      } catch {
        // Already disconnected.
      }

      remaining -= 1;

      if (remaining === 0) {
        try {
          gain.disconnect();
        } catch {
          // Already disconnected.
        }

        gainsRef.current.delete(gain);
      }
    };

    oscillator.start(now);
    oscillator.stop(now + duration + 0.05);
  });
}

// ==========================================
// SOCKET ACKNOWLEDGEMENT HELPER
// ==========================================

function emitWithAck(socket, event, payload, timeout = 15000) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new Error('Connexion au serveur interrompue.'));
      return;
    }

    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;

      settled = true;

      reject(
        new Error('Le serveur ne répond pas. Réessayez.')
      );
    }, timeout);

    socket.emit(event, payload, result => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      resolve(result);
    });
  });
}

// ==========================================
// CALL OVERLAY
// ==========================================

export default function CallOverlay({
  socket,
  call,
  onClose,
  ringtoneContext: sharedRingtoneContext = null
}) {
  const isIncoming = call.mode === 'incoming';

  const participant = isIncoming
    ? call.caller
    : call.targetUser;

  const targetUserId = isIncoming
    ? call.caller?.id
    : call.targetUserId;

  const callType = call.callType || 'video';

  // ========================================
  // WEBRTC REFS
  // ========================================

  const pcRef = useRef(null);

  const peerCreationRef = useRef(null);

  const localRef = useRef(null);
  const remoteRef = useRef(null);

  const pendingRef = useRef([]);

  const localIceQueueRef = useRef([]);

  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const localVideoRef = useRef(null);

  const callIdRef = useRef(call.callId || null);

  const closedRef = useRef(false);

  const outgoingStartedRef = useRef(false);

  // ========================================
  // RINGTONE REFS
  // ========================================

  const ringtoneContextRef = useRef(
    sharedRingtoneContext || null
  );

  const ownsRingtoneContextRef = useRef(
    !sharedRingtoneContext
  );

  const ringtoneIntervalRef = useRef(null);
  const ringtoneStartingRef = useRef(false);

  const ringtoneOscillatorsRef = useRef(new Set());
  const ringtoneGainsRef = useRef(new Set());

  // ========================================
  // OTHER REFS
  // ========================================

  const notificationRef = useRef(null);
  const rejectionTimerRef = useRef(null);

  // ========================================
  // STATES
  // ========================================

  const [localStream, setLocalStream] = useState(null);

  const [remoteStream, setRemoteStream] = useState(null);

  const [status, setStatus] = useState(
    isIncoming ? 'ringing' : 'connecting'
  );

  const [error, setError] = useState('');

  const [micOn, setMicOn] = useState(true);

  const [cameraOn, setCameraOn] = useState(
    callType === 'video'
  );

  const [accepted, setAccepted] = useState(!isIncoming);

  const [notificationPermission, setNotificationPermission] =
    useState(() => {
      if (
        typeof window === 'undefined' ||
        !('Notification' in window)
      ) {
        return 'unsupported';
      }

      return window.Notification.permission;
    });

  // ========================================
  // RECEIVE SHARED AUDIO CONTEXT
  // ========================================

  useEffect(() => {
    if (
      !sharedRingtoneContext ||
      sharedRingtoneContext === ringtoneContextRef.current
    ) {
      return;
    }

    const previous = ringtoneContextRef.current;

    if (
      previous &&
      ownsRingtoneContextRef.current &&
      previous.state !== 'closed'
    ) {
      previous.close().catch(() => {});
    }

    ringtoneContextRef.current = sharedRingtoneContext;

    ownsRingtoneContextRef.current = false;
  }, [sharedRingtoneContext]);

  // ========================================
  // STOP RINGTONE
  // ========================================

  const stopRingtone = useCallback(() => {
    if (ringtoneIntervalRef.current !== null) {
      clearInterval(ringtoneIntervalRef.current);

      ringtoneIntervalRef.current = null;
    }

    ringtoneStartingRef.current = false;

    // Stop all active oscillators.
    for (const oscillator of ringtoneOscillatorsRef.current) {
      try {
        oscillator.onended = null;
        oscillator.stop();
      } catch {
        // Already stopped.
      }

      try {
        oscillator.disconnect();
      } catch {
        // Already disconnected.
      }
    }

    ringtoneOscillatorsRef.current.clear();

    // Disconnect active gain nodes.
    for (const gain of ringtoneGainsRef.current) {
      try {
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    }

    ringtoneGainsRef.current.clear();

    // Stop mobile vibration if supported.
    try {
      if (typeof navigator !== 'undefined') {
        navigator.vibrate?.(0);
      }
    } catch {
      // Not supported.
    }

    // Do not suspend the shared AudioContext here.
    // AppShell owns that context and may need it
    // for a subsequent outgoing ringtone.
  }, []);

  // ========================================
  // DISMISS DESKTOP NOTIFICATION
  // ========================================

  const dismissNotification = useCallback(() => {
    if (!notificationRef.current) return;

    try {
      notificationRef.current.close();
    } catch {
      // Already closed.
    }

    notificationRef.current = null;
  }, []);

  // ========================================
  // SEND QUEUED LOCAL ICE CANDIDATES
  // ========================================

  const flushLocalCandidates = useCallback(() => {
    const currentCallId = callIdRef.current;

    if (
      !currentCallId ||
      !targetUserId ||
      closedRef.current
    ) {
      return;
    }

    const candidates = [...localIceQueueRef.current];

    localIceQueueRef.current = [];

    for (const candidate of candidates) {
      socket.emit('call:ice', {
        targetUserId,
        candidate,
        callId: currentCallId
      });
    }
  }, [socket, targetUserId]);

  // ========================================
  // ADD PENDING REMOTE ICE CANDIDATES
  // ========================================

  const addPendingCandidates = useCallback(async pc => {
    if (
      !pc ||
      pc.signalingState === 'closed' ||
      !pc.remoteDescription
    ) {
      return;
    }

    const pending = [...pendingRef.current];

    pendingRef.current = [];

    for (const candidate of pending) {
      if (closedRef.current) return;

      try {
        await pc.addIceCandidate(
          new RTCIceCandidate(candidate)
        );
      } catch (err) {
        // Duplicate or stale candidates can be ignored.
        console.warn(
          '[WEBRTC] ICE candidate ignored:',
          err.message
        );
      }
    }
  }, []);

  // ========================================
  // START RINGTONE / RINGBACK
  // ========================================

  const startRingtone = useCallback(async () => {
    const shouldRing =
      status === 'ringing' &&
      (!isIncoming || !accepted) &&
      !closedRef.current;

    if (!shouldRing) return;

    if (
      ringtoneIntervalRef.current !== null ||
      ringtoneStartingRef.current
    ) {
      return;
    }

    ringtoneStartingRef.current = true;

    try {
      const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContextClass) {
        console.warn(
          '[CALL AUDIO] Web Audio API unavailable.'
        );

        return;
      }

      let context = ringtoneContextRef.current;

      if (!context || context.state === 'closed') {
        context = new AudioContextClass();

        ringtoneContextRef.current = context;

        ownsRingtoneContextRef.current = true;
      }

      if (context.state !== 'running') {
        await context.resume();
      }

      if (
        context.state !== 'running' ||
        closedRef.current ||
        status !== 'ringing' ||
        (isIncoming && accepted)
      ) {
        return;
      }

      const ringtoneMode = isIncoming
        ? 'incoming'
        : 'outgoing';

      playRingtoneBurst(
        context,
        ringtoneOscillatorsRef,
        ringtoneGainsRef,
        ringtoneMode
      );

      const interval = isIncoming ? 2500 : 4000;

      ringtoneIntervalRef.current = setInterval(() => {
        if (
          closedRef.current ||
          status !== 'ringing' ||
          (isIncoming && accepted)
        ) {
          stopRingtone();
          return;
        }

        playRingtoneBurst(
          context,
          ringtoneOscillatorsRef,
          ringtoneGainsRef,
          ringtoneMode
        );
      }, interval);

      console.log(
        `[CALL AUDIO] ${ringtoneMode} started.`
      );

    } catch (err) {
      console.warn(
        '[CALL AUDIO] Unable to start ringtone:',
        err.message
      );
    } finally {
      ringtoneStartingRef.current = false;
    }
  }, [
    isIncoming,
    accepted,
    status,
    stopRingtone
  ]);

  // ========================================
  // ENABLE DESKTOP NOTIFICATIONS
  // ========================================

  const enableCallNotifications = async () => {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      setNotificationPermission('unsupported');
      return;
    }

    try {
      const permission =
        await window.Notification.requestPermission();

      setNotificationPermission(permission);

      if (permission !== 'granted') {
        setError(
          'Les notifications du navigateur ne sont pas autorisées.'
        );
      } else {
        setError('');
      }

    } catch (err) {
      console.warn(
        '[CALL NOTIFICATION]',
        err
      );

      setError(
        'Impossible d’activer les notifications du navigateur.'
      );
    }
  };

  // ========================================
  // RINGTONE + AUTOPLAY UNLOCK
  // INCOMING AND OUTGOING
  // ========================================

  useEffect(() => {
    const shouldRing =
      status === 'ringing' &&
      (!isIncoming || !accepted) &&
      !closedRef.current;

    if (!shouldRing) {
      stopRingtone();
      return undefined;
    }

    startRingtone();

    const unlockAudio = () => {
      startRingtone();
    };

    document.addEventListener(
      'pointerdown',
      unlockAudio,
      true
    );

    document.addEventListener(
      'keydown',
      unlockAudio,
      true
    );

    document.addEventListener(
      'touchstart',
      unlockAudio,
      true
    );

    return () => {
      document.removeEventListener(
        'pointerdown',
        unlockAudio,
        true
      );

      document.removeEventListener(
        'keydown',
        unlockAudio,
        true
      );

      document.removeEventListener(
        'touchstart',
        unlockAudio,
        true
      );

      stopRingtone();
    };
  }, [
    isIncoming,
    accepted,
    status,
    startRingtone,
    stopRingtone
  ]);

  // ========================================
  // DESKTOP INCOMING CALL NOTIFICATION
  // ========================================

  useEffect(() => {
    if (
      !isIncoming ||
      accepted ||
      status === 'ended' ||
      status === 'error' ||
      notificationPermission !== 'granted' ||
      !('Notification' in window)
    ) {
      return undefined;
    }

    let notification;

    try {
      const callerName =
        participant?.display_name ||
        participant?.username ||
        'Un contact';

      notification = new window.Notification(
        callType === 'video'
          ? 'Appel vidéo entrant'
          : 'Appel audio entrant',
        {
          body: `${callerName} vous appelle sur NovaChat.`,
          tag: `novachat-call-${call.callId || 'incoming'}`,
          requireInteraction: true,
          silent: true
        }
      );

      notification.onclick = () => {
        window.focus();
        notification.close();
      };

      notificationRef.current = notification;

    } catch (err) {
      console.warn(
        '[CALL DESKTOP NOTIFICATION]',
        err.message
      );
    }

    return () => {
      try {
        notification?.close();
      } catch {
        // Already closed.
      }

      if (notificationRef.current === notification) {
        notificationRef.current = null;
      }
    };
  }, [
    isIncoming,
    accepted,
    status,
    notificationPermission,
    call.callId,
    callType,
    participant?.display_name,
    participant?.username
  ]);

  // ========================================
  // GET USER MEDIA
  // ========================================

  const acquireMedia = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Votre navigateur ne permet pas d’utiliser la caméra ou le microphone. Vérifiez HTTPS et les autorisations.'
      );
    }

    const stream =
      await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        },

        video:
          callType === 'video'
            ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user'
              }
            : false
      });

    if (closedRef.current) {
      stream.getTracks().forEach(track => track.stop());

      throw new Error('Appel terminé.');
    }

    localRef.current = stream;

    setLocalStream(stream);

    return stream;
  }, [callType]);

  // ========================================
  // STOP MEDIA
  // ========================================

  const stopMedia = useCallback(() => {
    const pc = pcRef.current;

    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.oniceconnectionstatechange = null;
      pc.onicecandidateerror = null;
      pc.onconnectionstatechange = null;

      try {
        pc.close();
      } catch {
        // Already closed.
      }

      pcRef.current = null;
    }

    if (localRef.current) {
      localRef.current
        .getTracks()
        .forEach(track => track.stop());

      localRef.current = null;
    }

    remoteRef.current = null;

    pendingRef.current = [];
    localIceQueueRef.current = [];

    if (remoteVideoRef.current) {
      remoteVideoRef.current.pause();
      remoteVideoRef.current.srcObject = null;
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
    }

    if (localVideoRef.current) {
      localVideoRef.current.pause();
      localVideoRef.current.srcObject = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
  }, []);

  // ========================================
  // CREATE PEER CONNECTION USING METERED TURN
  // ========================================

  const createPeer = useCallback(async () => {
    if (closedRef.current) {
      throw new Error('Appel terminé.');
    }

    if (pcRef.current) {
      return pcRef.current;
    }

    // Prevent multiple TURN requests and
    // multiple RTCPeerConnection instances.
    if (peerCreationRef.current) {
      return peerCreationRef.current;
    }

    const creation = (async () => {
      let activeIceServers = fallbackIceServers;

      // ======================================
      // FETCH METERED TURN CREDENTIALS
      // ======================================

      try {
        const { data } = await api.get(
          '/turn/credentials',
          {
            timeout: 15000
          }
        );

        if (
          !data?.success ||
          !Array.isArray(data.iceServers) ||
          data.iceServers.length === 0
        ) {
          throw new Error(
            'Réponse TURN invalide.'
          );
        }

        const validIceServers = data.iceServers.filter(
          server => {
            if (!server || !server.urls) {
              return false;
            }

            return (
              typeof server.urls === 'string' ||
              Array.isArray(server.urls)
            );
          }
        );

        const hasTurnServer = validIceServers.some(server => {
          const urls = Array.isArray(server.urls)
            ? server.urls
            : [server.urls];

          return urls.some(url =>
            /^turns?:/i.test(url)
          );
        });

        if (!hasTurnServer) {
          throw new Error(
            'Aucun serveur TURN trouvé dans la réponse Metered.'
          );
        }

        activeIceServers = validIceServers;

        console.log(
          '[WEBRTC] Metered TURN credentials loaded:',
          validIceServers.length
        );

      } catch (err) {
        console.error(
          '[WEBRTC] Metered TURN unavailable. Using STUN fallback:',
          err.response?.data?.message || err.message
        );

        activeIceServers = fallbackIceServers;
      }

      if (closedRef.current) {
        throw new Error('Appel terminé.');
      }

      // ======================================
      // CREATE RTCPeerConnection
      // ======================================

      if (typeof RTCPeerConnection === 'undefined') {
        throw new Error(
          'WebRTC n’est pas pris en charge par ce navigateur.'
        );
      }

      const pc = new RTCPeerConnection({
        iceServers: activeIceServers,
        iceCandidatePoolSize: 10
      });

      pcRef.current = pc;

      // ======================================
      // LOCAL ICE CANDIDATES
      // ======================================

      pc.onicecandidate = event => {
        if (!event.candidate || closedRef.current) {
          return;
        }

        const candidate =
          event.candidate.toJSON
            ? event.candidate.toJSON()
            : event.candidate;

        // Outgoing calls do not have a callId
        // until the server acknowledges call:offer.
        if (!callIdRef.current) {
          localIceQueueRef.current.push(candidate);
          return;
        }

        if (!targetUserId) return;

        socket.emit('call:ice', {
          targetUserId,
          candidate,
          callId: callIdRef.current
        });
      };

      // ======================================
      // REMOTE TRACKS
      // ======================================

      pc.ontrack = event => {
        if (closedRef.current) return;

        let stream = remoteRef.current;

        const incomingStream = event.streams?.[0];

        if (!stream) {
          stream = incomingStream || new MediaStream();
        }

        if (
          incomingStream &&
          incomingStream !== stream
        ) {
          for (const track of incomingStream.getTracks()) {
            const exists = stream
              .getTracks()
              .some(existing => existing.id === track.id);

            if (!exists) {
              stream.addTrack(track);
            }
          }
        }

        if (!incomingStream) {
          const exists = stream
            .getTracks()
            .some(track => track.id === event.track.id);

          if (!exists) {
            stream.addTrack(event.track);
          }
        }

        remoteRef.current = stream;

        // Create a new MediaStream reference so React
        // also updates when another remote track arrives.
        setRemoteStream(
          new MediaStream(stream.getTracks())
        );

        console.log('[WEBRTC] Remote track received:', {
          kind: event.track.kind,
          state: event.track.readyState
        });
      };

      // ======================================
      // ICE CONNECTION STATE
      // ======================================

      pc.oniceconnectionstatechange = () => {
        if (closedRef.current) return;

        console.log(
          '[WEBRTC] ICE state:',
          pc.iceConnectionState
        );

        if (
          pc.iceConnectionState === 'connected' ||
          pc.iceConnectionState === 'completed'
        ) {
          stopRingtone();
        }

        if (pc.iceConnectionState === 'failed') {
          stopRingtone();

          setError(
            'Connexion ICE échouée. Vérifiez le serveur TURN et les paramètres réseau.'
          );
        }

        if (pc.iceConnectionState === 'disconnected') {
          setStatus('reconnecting');
        }
      };

      // ======================================
      // ICE CANDIDATE ERRORS
      // ======================================

      pc.onicecandidateerror = event => {
        console.error('[WEBRTC] ICE candidate error:', {
          url: event.url,
          code: event.errorCode,
          text: event.errorText
        });
      };

      // ======================================
      // PEER CONNECTION STATE
      // ======================================

      pc.onconnectionstatechange = () => {
        if (closedRef.current) return;

        console.log(
          '[WEBRTC] Connection state:',
          pc.connectionState
        );

        if (pc.connectionState === 'connected') {
          stopRingtone();
          setError('');
          setStatus('connected');
        }

        if (pc.connectionState === 'failed') {
          stopRingtone();

          setError(
            'Connexion WebRTC impossible. Vérifiez le serveur TURN, les autorisations et votre réseau.'
          );

          setStatus('error');
        }

        if (pc.connectionState === 'disconnected') {
          setStatus('reconnecting');
        }
      };

      return pc;
    })();

    peerCreationRef.current = creation;

    try {
      return await creation;
    } finally {
      if (peerCreationRef.current === creation) {
        peerCreationRef.current = null;
      }
    }
  }, [
    socket,
    targetUserId,
    stopRingtone
  ]);

  // ========================================
  // CLOSE CALL
  // ========================================

  const closeCall = useCallback(
    (notify = true) => {
      if (closedRef.current) return;

      closedRef.current = true;

      stopRingtone();
      dismissNotification();

      if (rejectionTimerRef.current !== null) {
        clearTimeout(rejectionTimerRef.current);

        rejectionTimerRef.current = null;
      }

      if (
        notify &&
        callIdRef.current &&
        targetUserId
      ) {
        socket.emit('call:end', {
          callId: callIdRef.current,
          targetUserId
        });
      }

      stopMedia();

      onClose();
    },
    [
      onClose,
      socket,
      stopMedia,
      stopRingtone,
      dismissNotification,
      targetUserId
    ]
  );

  // ========================================
  // START OUTGOING CALL
  // ========================================

  const startOutgoing = useCallback(async () => {
    if (outgoingStartedRef.current) return;

    outgoingStartedRef.current = true;

    try {
      if (!socket?.connected) {
        throw new Error(
          'Connexion au serveur interrompue.'
        );
      }

      if (!targetUserId || !call.conversationId) {
        throw new Error(
          'Informations de l’appel manquantes.'
        );
      }

      // Get camera and microphone.
      const stream = await acquireMedia();

      if (closedRef.current) return;

      // Fetch TURN servers and create PeerConnection.
      const pc = await createPeer();

      if (closedRef.current) return;

      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      // Create SDP offer.
      const offer = await pc.createOffer();

      if (closedRef.current) return;

      await pc.setLocalDescription(offer);

      if (closedRef.current) return;

      // Send offer immediately.
      // ICE candidates are transmitted through call:ice.
      const result = await emitWithAck(
        socket,
        'call:offer',
        {
          conversationId: call.conversationId,
          targetUserId,
          offer: pc.localDescription,
          callType
        },
        20000
      );

      if (!result?.ok) {
        throw new Error(
          result?.message || 'Impossible de lancer l’appel.'
        );
      }

      // Server has now assigned the call ID.
      callIdRef.current = result.callId;

      // The user may have cancelled while waiting
      // for the server acknowledgement.
      if (closedRef.current) {
        socket.emit('call:end', {
          callId: result.callId,
          targetUserId
        });

        return;
      }

      // Send candidates gathered before the ACK.
      flushLocalCandidates();

      setStatus('ringing');

      console.log(
        '[CALL] Outgoing call created:',
        result.callId
      );

    } catch (err) {
      if (closedRef.current) return;

      stopRingtone();

      setError(
        err.name === 'NotAllowedError'
          ? 'Autorisez la caméra et le microphone dans votre navigateur.'
          : err.message ||
            'Impossible de lancer cet appel.'
      );

      setStatus('error');

      stopMedia();
    }
  }, [
    socket,
    targetUserId,
    call.conversationId,
    callType,
    acquireMedia,
    createPeer,
    flushLocalCandidates,
    stopRingtone,
    stopMedia
  ]);

  // ========================================
  // ACCEPT INCOMING CALL
  // ========================================

  const acceptCall = async () => {
    if (accepted || closedRef.current) return;

    stopRingtone();
    dismissNotification();

    setAccepted(true);
    setStatus('connecting');
    setError('');

    try {
      if (!socket?.connected) {
        throw new Error(
          'Connexion au serveur interrompue.'
        );
      }

      if (!call.offer || !call.callId) {
        throw new Error(
          'Offre d’appel invalide ou expirée.'
        );
      }

      const stream = await acquireMedia();

      if (closedRef.current) return;

      const pc = await createPeer();

      if (closedRef.current) return;

      stream.getTracks().forEach(track => {
        pc.addTrack(track, stream);
      });

      // Apply caller's SDP offer.
      await pc.setRemoteDescription(
        new RTCSessionDescription(call.offer)
      );

      // Add candidates received before remote description.
      await addPendingCandidates(pc);

      if (closedRef.current) return;

      const answer = await pc.createAnswer();

      await pc.setLocalDescription(answer);

      if (closedRef.current) return;

      // Send SDP answer. ICE candidates continue
      // to be sent through call:ice.
      const result = await emitWithAck(
        socket,
        'call:answer',
        {
          callId: call.callId,
          answer: pc.localDescription,
          targetUserId
        }
      );

      if (!result?.ok) {
        throw new Error(
          result?.message ||
          'Impossible de répondre à cet appel.'
        );
      }

      console.log(
        '[CALL] Incoming call answered:',
        call.callId
      );

      // Do not set connected here.
      // The PeerConnection state event does that.

    } catch (err) {
      if (closedRef.current) return;

      stopRingtone();

      setError(
        err.name === 'NotAllowedError'
          ? 'Autorisez la caméra et le microphone pour répondre.'
          : err.message ||
            'Impossible de répondre à cet appel.'
      );

      setStatus('error');

      stopMedia();
    }
  };

  // ========================================
  // REJECT INCOMING CALL
  // ========================================

  const rejectCall = () => {
    if (closedRef.current) return;

    stopRingtone();
    dismissNotification();

    socket.emit('call:reject', {
      callId: call.callId,
      targetUserId
    });

    closeCall(false);
  };

  // ========================================
  // SOCKET EVENTS
  // ========================================

  useEffect(() => {
    if (!socket) return undefined;

    // ======================================
    // CALL ANSWERED
    // ======================================

    const answered = async payload => {
      if (
        payload.callId !== callIdRef.current ||
        !pcRef.current ||
        closedRef.current
      ) {
        return;
      }

      try {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription(payload.answer)
        );

        await addPendingCandidates(pcRef.current);

        // The actual connected state is handled
        // by pc.onconnectionstatechange.

        console.log(
          '[CALL] Remote answer applied:',
          payload.callId
        );

      } catch (err) {
        if (closedRef.current) return;

        stopRingtone();

        setError(
          `Négociation WebRTC échouée : ${err.message}`
        );

        setStatus('error');
      }
    };

    // ======================================
    // REMOTE ICE CANDIDATE
    // ======================================

    const ice = async payload => {
      if (closedRef.current || !payload?.candidate) {
        return;
      }

      if (
        payload.callId &&
        callIdRef.current &&
        payload.callId !== callIdRef.current
      ) {
        return;
      }

      const pc = pcRef.current;

      // Queue candidates until the peer connection
      // and remote description are ready.
      if (!pc || !pc.remoteDescription) {
        pendingRef.current.push(payload.candidate);
        return;
      }

      try {
        await pc.addIceCandidate(
          new RTCIceCandidate(payload.candidate)
        );

      } catch (err) {
        console.warn(
          '[WEBRTC] Remote ICE candidate ignored:',
          err.message
        );
      }
    };

    // ======================================
    // CALL ENDED
    // ======================================

    const ended = payload => {
      if (
        !payload?.callId ||
        !callIdRef.current ||
        payload.callId === callIdRef.current
      ) {
        closeCall(false);
      }
    };

    // ======================================
    // CALL REJECTED
    // ======================================

    const rejected = payload => {
      if (
        payload?.callId &&
        callIdRef.current &&
        payload.callId !== callIdRef.current
      ) {
        return;
      }

      stopRingtone();
      dismissNotification();

      setError('L’appel a été refusé.');

      setStatus('ended');

      rejectionTimerRef.current = setTimeout(() => {
        closeCall(false);
      }, 1200);
    };

    // ======================================
    // REGISTER LISTENERS
    // ======================================

    socket.on('call:answered', answered);
    socket.on('call:ice', ice);
    socket.on('call:ended', ended);
    socket.on('call:rejected', rejected);

    // ======================================
    // START OUTGOING CALL
    // ======================================

    if (
      !isIncoming &&
      !outgoingStartedRef.current
    ) {
      startOutgoing();
    }

    // ======================================
    // CLEANUP
    // ======================================

    return () => {
      socket.off('call:answered', answered);
      socket.off('call:ice', ice);
      socket.off('call:ended', ended);
      socket.off('call:rejected', rejected);
    };
  }, [
    socket,
    isIncoming,
    startOutgoing,
    addPendingCandidates,
    closeCall,
    stopRingtone,
    dismissNotification
  ]);

  // ========================================
  // REMOTE MEDIA
  // ========================================

  useEffect(() => {
    if (!remoteStream) return;

    // Remote video is muted because the separate
    // audio element handles remote sound.
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;

      remoteVideoRef.current.play().catch(err => {
        console.warn(
          '[REMOTE VIDEO PLAY]',
          err.message
        );
      });
    }

    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStream;

      remoteAudioRef.current.play().catch(err => {
        console.warn(
          '[REMOTE AUDIO PLAY]',
          err.message
        );
      });
    }
  }, [remoteStream]);

  // ========================================
  // LOCAL VIDEO
  // ========================================

  useEffect(() => {
    if (!localStream || !localVideoRef.current) {
      return;
    }

    localVideoRef.current.srcObject = localStream;

    localVideoRef.current.play().catch(err => {
      console.warn(
        '[LOCAL VIDEO PLAY]',
        err.message
      );
    });
  }, [localStream]);

  // ========================================
  // FINAL CLEANUP
  // ========================================

  useEffect(() => {
    return () => {
      closedRef.current = true;

      stopRingtone();
      dismissNotification();

      if (rejectionTimerRef.current !== null) {
        clearTimeout(rejectionTimerRef.current);
      }

      // Close only a context created by this component.
      // AppShell owns a shared context.
      const context = ringtoneContextRef.current;

      if (
        context &&
        ownsRingtoneContextRef.current &&
        context.state !== 'closed'
      ) {
        context.close().catch(() => {});
      }

      ringtoneContextRef.current = null;

      // Stop local tracks and close the peer.
      const pc = pcRef.current;

      if (pc) {
        pc.ontrack = null;
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;

        try {
          pc.close();
        } catch {
          // Already closed.
        }

        pcRef.current = null;
      }

      if (localRef.current) {
        localRef.current
          .getTracks()
          .forEach(track => track.stop());

        localRef.current = null;
      }
    };
  }, [
    stopRingtone,
    dismissNotification
  ]);

  // ========================================
  // MICROPHONE
  // ========================================

  const toggleMic = () => {
    const next = !micOn;

    setMicOn(next);

    localRef.current
      ?.getAudioTracks()
      .forEach(track => {
        track.enabled = next;
      });
  };

  // ========================================
  // CAMERA
  // ========================================

  const toggleCamera = () => {
    const next = !cameraOn;

    setCameraOn(next);

    localRef.current
      ?.getVideoTracks()
      .forEach(track => {
        track.enabled = next;
      });
  };

  // ========================================
  // STATUS LABEL
  // ========================================

  const statusLabel =
    status === 'ringing'
      ? isIncoming
        ? 'Appel entrant…'
        : 'Ça sonne…'
      : status === 'connected'
        ? 'Appel connecté'
        : status === 'reconnecting'
          ? 'Reconnexion…'
          : status === 'error'
            ? 'Problème de connexion'
            : status === 'ended'
              ? 'Appel terminé'
              : 'Connexion…';

  const isConnected = status === 'connected';

  const hasRemoteVideo = Boolean(
    callType === 'video' &&
    remoteStream?.getVideoTracks().some(
      track => track.readyState === 'live'
    )
  );

  // ========================================
  // RENDER
  // ========================================

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={
        isIncoming
          ? 'Appel entrant'
          : 'Appel en cours'
      }
    >
      <div className="relative flex h-[min(760px,94vh)] w-full max-w-4xl flex-col overflow-hidden rounded-[32px] bg-[#0b141a] text-slate-100 shadow-[0_30px_100px_-20px_rgba(0,0,0,0.9)] ring-1 ring-white/10">

        {/* AMBIENT GLOWS */}

        <div className="pointer-events-none absolute -top-32 left-1/4 h-80 w-80 rounded-full bg-emerald-500/15 blur-3xl" />

        <div className="pointer-events-none absolute -bottom-32 right-1/4 h-80 w-80 rounded-full bg-teal-500/15 blur-3xl" />

        {/* TOP BAR */}

        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-white/5 bg-[#202c33]/90 px-4 py-3.5 backdrop-blur-xl sm:px-7">

          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Signal size={14} />
            </span>

            NovaChat · {callType === 'video' ? 'Visio' : 'Audio'}
          </div>

          <div className="flex items-center gap-2">

            {isIncoming &&
              notificationPermission === 'default' && (
                <button
                  type="button"
                  onClick={enableCallNotifications}
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/20 transition hover:bg-emerald-500/20 sm:px-3"
                  title="Activer les notifications de bureau"
                >
                  <Volume2 size={13} />

                  <span className="hidden sm:inline">
                    Alerte bureau
                  </span>
                </button>
              )}

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 ${
                isConnected
                  ? 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/30'
                  : status === 'error' || status === 'ended'
                    ? 'bg-rose-500/15 text-rose-400 ring-rose-500/30'
                    : 'bg-white/5 text-slate-300 ring-white/10'
              }`}
            >
              {isConnected ? (
                <Wifi size={12} />
              ) : status === 'error' || status === 'ended' ? (
                <AlertCircle size={12} />
              ) : (
                <LoaderCircle
                  size={12}
                  className="animate-spin"
                />
              )}

              {statusLabel}
            </span>
          </div>
        </div>

        {/* REMOTE AUDIO
            This element plays the remote audio track
            for both audio and video calls. */}

        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          className="hidden"
        />

        {/* MAIN STAGE */}

        <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center p-4">

          <div className="absolute inset-3 overflow-hidden rounded-3xl bg-[#111b21] ring-1 ring-white/5 sm:inset-6">

            <div
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  'radial-gradient(rgba(255,255,255,0.05) 1px, transparent 1px)',
                backgroundSize: '22px 22px'
              }}
            />

            {/* REMOTE VIDEO */}

            {hasRemoteVideo ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted
                className="relative h-full w-full object-cover"
              />
            ) : (
              <div className="relative flex h-full flex-col items-center justify-center p-6 text-center">

                <div className="relative">
                  <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />

                  <Avatar
                    user={participant}
                    size="xl"
                    ring
                  />
                </div>

                <p className="mt-6 font-display text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {participant?.display_name ||
                    participant?.username ||
                    'Contact'}
                </p>

                <p className="mt-1 text-xs font-medium text-slate-400">
                  {callType === 'audio'
                    ? 'Appel audio sécurisé'
                    : 'En attente de la vidéo…'}
                </p>

                <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-slate-300 ring-1 ring-white/10">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isConnected
                        ? 'bg-emerald-400'
                        : 'animate-pulse bg-amber-400'
                    }`}
                  />

                  {statusLabel}
                </span>

                {isIncoming && status === 'ringing' && (
                  <p className="mt-4 text-xs font-semibold text-emerald-400">
                    Vous recevez un appel…
                  </p>
                )}

                {!isIncoming && status === 'ringing' && (
                  <p className="mt-4 text-[11px] text-emerald-400">
                    Tuut… Tuut… En attente de réponse…
                  </p>
                )}
              </div>
            )}
          </div>

          {/* LOCAL VIDEO PIP */}

          {callType === 'video' && localStream && (
            <div className="absolute bottom-6 right-6 z-20 h-28 w-40 overflow-hidden rounded-2xl border border-white/15 bg-[#111b21] shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)] sm:bottom-10 sm:right-10 sm:h-36 sm:w-52">

              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full object-cover transition-opacity ${
                  cameraOn
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              />

              {!cameraOn && (
                <div className="absolute inset-0 flex items-center justify-center bg-[#202c33]">
                  <Avatar
                    user={{ display_name: 'Vous' }}
                    size="md"
                  />
                </div>
              )}

              <span className="pointer-events-none absolute bottom-1.5 left-2 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                Vous
              </span>
            </div>
          )}
        </div>

        {/* ERROR */}

        {error && (
          <div className="relative z-20 mx-5 mb-2 flex items-center justify-center gap-2 rounded-2xl bg-rose-500/15 px-4 py-2.5 text-center text-xs font-semibold text-rose-200 ring-1 ring-rose-500/30 sm:mx-8">
            <AlertCircle
              size={14}
              className="shrink-0 text-rose-400"
            />

            {error}
          </div>
        )}

        {/* CONTROLS */}

        <div className="relative z-10 flex items-center justify-center gap-3 border-t border-white/5 bg-[#202c33]/90 px-5 py-5 backdrop-blur-xl sm:gap-4 sm:py-6">

          {/* INCOMING CALL CONTROLS */}

          {isIncoming && !accepted ? (
            <>
              <button
                type="button"
                onClick={rejectCall}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-900/40 transition hover:scale-105 hover:bg-rose-600 active:scale-95"
                title="Refuser"
                aria-label="Refuser l'appel"
              >
                <PhoneOff size={23} />
              </button>

              <button
                type="button"
                onClick={acceptCall}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-900/40 transition hover:scale-105 hover:bg-emerald-400 active:scale-95"
                title="Accepter"
                aria-label="Accepter l'appel"
              >
                <Phone size={23} />
              </button>
            </>
          ) : (
            <>
              {/* MICROPHONE */}

              <button
                type="button"
                onClick={toggleMic}
                disabled={!localStream}
                className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                  micOn
                    ? 'bg-white/10 text-white hover:bg-white/20'
                    : 'bg-rose-500 text-white shadow-lg shadow-rose-900/30'
                }`}
                title={
                  micOn
                    ? 'Couper le micro'
                    : 'Activer le micro'
                }
              >
                {micOn ? (
                  <Mic size={20} />
                ) : (
                  <MicOff size={20} />
                )}
              </button>

              {/* CAMERA */}

              {callType === 'video' && (
                <button
                  type="button"
                  onClick={toggleCamera}
                  disabled={!localStream}
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
                    cameraOn
                      ? 'bg-white/10 text-white hover:bg-white/20'
                      : 'bg-rose-500 text-white shadow-lg shadow-rose-900/30'
                  }`}
                  title={
                    cameraOn
                      ? 'Couper la caméra'
                      : 'Activer la caméra'
                  }
                >
                  {cameraOn ? (
                    <Video size={20} />
                  ) : (
                    <VideoOff size={20} />
                  )}
                </button>
              )}

              {callType === 'audio' && (
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/25">
                  <Volume2 size={20} />
                </span>
              )}

              {/* END CALL */}

              <button
                type="button"
                onClick={() => closeCall(true)}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-900/40 transition hover:scale-105 hover:bg-rose-600 active:scale-95"
                title="Terminer l’appel"
                aria-label="Terminer l'appel"
              >
                <PhoneOff size={23} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
