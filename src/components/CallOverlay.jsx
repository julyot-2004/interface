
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

  const participantName =
    participant?.display_name ||
    participant?.username ||
    'Contact';

  const connectionTone =
    isConnected
      ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/25'
      : status === 'error' || status === 'ended'
        ? 'bg-rose-500/15 text-rose-300 ring-rose-400/25'
        : 'bg-white/10 text-white ring-white/15';

  return (
    <div
      className="
        fixed inset-0 z-[120]
        flex items-center justify-center
        overflow-hidden bg-black p-0
        sm:bg-black/80 sm:p-4
        md:backdrop-blur-md
      "
      style={{
        height: '100dvh',
        width: '100vw',
        maxWidth: '100vw',
        overscrollBehavior: 'none'
      }}
      role="dialog"
      aria-modal="true"
      aria-label={
        isIncoming
          ? 'Appel entrant'
          : 'Appel en cours'
      }
    >
      <div
        className="
          relative flex
          h-[100dvh] min-h-0
          w-full max-w-5xl
          flex-col overflow-hidden
          bg-[#070b10] text-white
          sm:h-[min(820px,92svh)]
          sm:rounded-[28px]
          sm:ring-1 sm:ring-white/10
          sm:shadow-[0_30px_100px_-20px_rgba(0,0,0,0.9)]
        "
      >
        {/* ====================================
            REMOTE VIDEO / BACKGROUND STAGE
        ==================================== */}

        <div className="absolute inset-0 z-0 overflow-hidden bg-[#080d13]">
          {hasRemoteVideo ? (
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className="
                absolute inset-0
                h-full w-full max-w-none
                object-cover object-center
                sm:object-contain
                md:object-cover
              "
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,_#1a3033_0%,_#0c171c_48%,_#070b10_100%)] px-6 pb-32 pt-28 text-center">
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-500/10 blur-3xl sm:h-96 sm:w-96" />

              <div className="relative">
                <span className="absolute -inset-4 rounded-full border border-emerald-400/10" />
                <span className="absolute -inset-8 rounded-full border border-emerald-400/5" />

                {status === 'ringing' && (
                  <span className="absolute -inset-5 animate-ping rounded-full bg-emerald-400/10" />
                )}

                <div className="relative flex h-28 w-28 items-center justify-center rounded-full border border-white/15 bg-white/10 shadow-2xl backdrop-blur-xl sm:h-36 sm:w-36">
                  <Avatar
                    user={participant}
                    size="xl"
                    ring
                  />
                </div>
              </div>

              <h2 className="relative mt-7 max-w-[80vw] truncate font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {participantName}
              </h2>

              <p className="relative mt-2 text-sm font-medium text-white/60">
                {callType === 'audio'
                  ? 'Appel audio'
                  : hasRemoteVideo
                    ? 'Vidéo connectée'
                    : 'En attente de la vidéo…'}
              </p>

              <span
                className={`
                  relative mt-5 inline-flex items-center gap-2
                  rounded-full px-4 py-2
                  text-xs font-semibold ring-1 backdrop-blur-md
                  ${connectionTone}
                `}
              >
                {isConnected ? (
                  <Wifi size={14} />
                ) : status === 'error' || status === 'ended' ? (
                  <AlertCircle size={14} />
                ) : (
                  <LoaderCircle
                    size={14}
                    className="animate-spin"
                  />
                )}

                {statusLabel}
              </span>

              {isIncoming && status === 'ringing' && (
                <p className="relative mt-5 text-sm font-semibold text-emerald-300">
                  Vous recevez un appel…
                </p>
              )}

              {!isIncoming && status === 'ringing' && (
                <p className="relative mt-5 text-sm text-emerald-300">
                  Appel en cours de sonnerie…
                </p>
              )}
            </div>
          )}

          {/* Bottom video gradient for contrast */}
          {hasRemoteVideo && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
          )}

          {/* Top video gradient */}
          {hasRemoteVideo && (
            <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/65 to-transparent" />
          )}
        </div>

        {/* ====================================
            TOP BAR
        ==================================== */}

        <header
          className="
            absolute inset-x-0 top-0 z-30
            flex min-w-0 items-center justify-between gap-3
            px-4 pb-5
            pt-[calc(env(safe-area-inset-top)+14px)]
            sm:px-6 sm:pt-5
            sm:pb-4
          "
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-black/25 text-white shadow-lg backdrop-blur-xl">
              <Signal size={17} />
            </div>

            <div className="min-w-0">
              <p className="max-w-[48vw] truncate text-sm font-extrabold text-white drop-shadow sm:max-w-xs">
                {participantName}
              </p>

              <p className="mt-0.5 text-[11px] font-medium text-white/70">
                NovaChat · {callType === 'video' ? 'Appel vidéo' : 'Appel audio'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isIncoming &&
              notificationPermission === 'default' && (
                <button
                  type="button"
                  onClick={enableCallNotifications}
                  className="
                    inline-flex h-9 w-9 items-center justify-center
                    rounded-full border border-white/15
                    bg-black/25 text-white
                    shadow-lg backdrop-blur-xl
                    transition hover:bg-white/15
                    sm:h-auto sm:w-auto sm:gap-2
                    sm:px-3 sm:py-2
                  "
                  title="Activer les notifications"
                  aria-label="Activer les notifications"
                >
                  <Volume2 size={15} />

                  <span className="hidden text-xs font-bold sm:inline">
                    Notifications
                  </span>
                </button>
              )}

            <span
              className={`
                inline-flex max-w-[118px] items-center
                gap-1.5 rounded-full px-3 py-2
                text-[10px] font-bold ring-1
                shadow-lg backdrop-blur-xl sm:max-w-none
                sm:text-[11px]
                ${connectionTone}
              `}
            >
              {isConnected ? (
                <Wifi size={12} className="shrink-0" />
              ) : status === 'error' || status === 'ended' ? (
                <AlertCircle size={12} className="shrink-0" />
              ) : (
                <LoaderCircle
                  size={12}
                  className="shrink-0 animate-spin"
                />
              )}

              <span className="truncate">
                {statusLabel}
              </span>
            </span>
          </div>
        </header>

        {/* ====================================
            REMOTE AUDIO
        ==================================== */}

        <audio
          ref={remoteAudioRef}
          autoPlay
          playsInline
          className="hidden"
        />

        {/* ====================================
            LOCAL CAMERA PREVIEW / PICTURE IN PICTURE
        ==================================== */}

        {callType === 'video' && localStream && (
          <div
            className="
              absolute right-3 top-[calc(env(safe-area-inset-top)+82px)]
              z-30 h-36 w-28
              overflow-hidden rounded-[20px]
              border border-white/30
              bg-[#111b21]
              shadow-[0_12px_40px_rgba(0,0,0,0.55)]
              sm:right-6 sm:top-auto sm:bottom-28
              sm:h-44 sm:w-32
              md:h-48 md:w-36
            "
          >
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`
                h-full w-full
                object-cover
                transition-opacity
                ${cameraOn ? 'opacity-100' : 'opacity-0'}
              `}
            />

            {!cameraOn && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#17252b]">
                <Avatar
                  user={{ display_name: 'Vous' }}
                  size="lg"
                />

                <span className="text-[10px] font-semibold text-white/70">
                  Caméra désactivée
                </span>
              </div>
            )}

            <span className="pointer-events-none absolute bottom-2 left-2 rounded-full border border-white/10 bg-black/50 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-white backdrop-blur">
              Vous
            </span>
          </div>
        )}

        {/* ====================================
            ERROR MESSAGE
        ==================================== */}

        {error && (
          <div
            className="
              absolute inset-x-3
              bottom-[calc(env(safe-area-inset-bottom)+116px)]
              z-40 mx-auto flex max-w-xl
              items-start justify-center gap-2
              rounded-2xl border border-rose-400/25
              bg-[#3a151b]/90 px-3 py-3
              text-center text-xs font-semibold
              leading-5 text-rose-100
              shadow-xl backdrop-blur-xl
              sm:bottom-28 sm:px-4
            "
            role="alert"
          >
            <AlertCircle
              size={15}
              className="mt-0.5 shrink-0 text-rose-300"
            />

            <span className="min-w-0 break-words">
              {error}
            </span>
          </div>
        )}

        {/* ====================================
            CALL CONTROLS
        ==================================== */}

        <footer
          className="
            absolute inset-x-0 bottom-0 z-40
            flex flex-col items-center justify-end
            gap-3 px-4
            pb-[calc(env(safe-area-inset-bottom)+22px)]
            pt-16
            bg-gradient-to-t
            from-black/90 via-black/55 to-transparent
            sm:pb-8 sm:pt-20
          "
        >
          <div
            className="
              flex w-full max-w-md
              items-start justify-center
              gap-5 sm:gap-7
            "
          >
            {/* INCOMING CALL */}
            {isIncoming && !accepted ? (
              <>
                <div className="flex flex-1 flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={rejectCall}
                    className="
                      flex h-16 w-16 items-center justify-center
                      rounded-full bg-[#f04452] text-white
                      shadow-[0_8px_25px_rgba(240,68,82,0.35)]
                      transition hover:bg-rose-600
                      active:scale-90
                      focus-visible:outline-none
                      focus-visible:ring-4
                      focus-visible:ring-rose-300/40
                    "
                    title="Refuser"
                    aria-label="Refuser l'appel"
                  >
                    <PhoneOff size={25} />
                  </button>

                  <span className="text-[11px] font-semibold text-white/85">
                    Refuser
                  </span>
                </div>

                <div className="flex flex-1 flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={acceptCall}
                    className="
                      flex h-16 w-16 items-center justify-center
                      rounded-full bg-[#20c768] text-white
                      shadow-[0_8px_25px_rgba(32,199,104,0.35)]
                      transition hover:bg-emerald-400
                      active:scale-90
                      focus-visible:outline-none
                      focus-visible:ring-4
                      focus-visible:ring-emerald-300/40
                    "
                    title="Accepter"
                    aria-label="Accepter l'appel"
                  >
                    <Phone size={25} />
                  </button>

                  <span className="text-[11px] font-semibold text-white/85">
                    Accepter
                  </span>
                </div>
              </>
            ) : (
              <>
                {/* MICROPHONE */}
                <div className="flex flex-1 flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMic}
                    disabled={!localStream}
                    className={`
                      flex h-14 w-14 items-center justify-center
                      rounded-full border border-white/10
                      transition active:scale-90
                      disabled:cursor-not-allowed disabled:opacity-40
                      ${
                        micOn
                          ? 'bg-white/15 text-white hover:bg-white/25'
                          : 'bg-rose-500 text-white shadow-lg shadow-rose-900/30'
                      }
                    `}
                    title={
                      micOn
                        ? 'Couper le micro'
                        : 'Activer le micro'
                    }
                    aria-label={
                      micOn
                        ? 'Couper le microphone'
                        : 'Activer le microphone'
                    }
                  >
                    {micOn ? (
                      <Mic size={21} />
                    ) : (
                      <MicOff size={21} />
                    )}
                  </button>

                  <span className="text-[10px] font-semibold text-white/85">
                    {micOn ? 'Micro' : 'Muet'}
                  </span>
                </div>

                {/* CAMERA */}
                {callType === 'video' && (
                  <div className="flex flex-1 flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleCamera}
                      disabled={!localStream}
                      className={`
                        flex h-14 w-14 items-center justify-center
                        rounded-full border border-white/10
                        transition active:scale-90
                        disabled:cursor-not-allowed disabled:opacity-40
                        ${
                          cameraOn
                            ? 'bg-white/15 text-white hover:bg-white/25'
                            : 'bg-rose-500 text-white shadow-lg shadow-rose-900/30'
                        }
                      `}
                      title={
                        cameraOn
                          ? 'Couper la caméra'
                          : 'Activer la caméra'
                      }
                      aria-label={
                        cameraOn
                          ? 'Couper la caméra'
                          : 'Activer la caméra'
                      }
                    >
                      {cameraOn ? (
                        <Video size={21} />
                      ) : (
                        <VideoOff size={21} />
                      )}
                    </button>

                    <span className="text-[10px] font-semibold text-white/85">
                      Caméra
                    </span>
                  </div>
                )}

                {/* AUDIO MODE INDICATOR */}
                {callType === 'audio' && (
                  <div className="flex flex-1 flex-col items-center gap-2">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-500/15 text-emerald-300">
                      <Volume2 size={21} />
                    </span>

                    <span className="text-[10px] font-semibold text-white/85">
                      Audio
                    </span>
                  </div>
                )}

                {/* END CALL */}
                <div className="flex flex-1 flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => closeCall(true)}
                    className="
                      flex h-16 w-16 items-center justify-center
                      rounded-full bg-[#f04452] text-white
                      shadow-[0_8px_25px_rgba(240,68,82,0.35)]
                      transition hover:bg-rose-600
                      active:scale-90
                      focus-visible:outline-none
                      focus-visible:ring-4
                      focus-visible:ring-rose-300/40
                    "
                    title="Terminer l’appel"
                    aria-label="Terminer l'appel"
                  >
                    <PhoneOff size={25} />
                  </button>

                  <span className="text-[10px] font-semibold text-white/85">
                    Terminer
                  </span>
                </div>
              </>
            )}
          </div>

          {/* CALL STATUS FOOTNOTE */}
          <p className="max-w-[90vw] truncate text-center text-[10px] font-medium text-white/45">
            {isConnected
              ? 'Connexion sécurisée NovaChat'
              : statusLabel}
          </p>
        </footer>
      </div>
    </div>
  );
}
