import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';

import {
  MessageCircle,
  ShieldCheck,
  PhoneIncoming,
  Video,
  ArrowLeft,
  LoaderCircle,
  Wifi,
  WifiOff
} from 'lucide-react';

import { useAuth } from './context/AuthContext';

import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import CallOverlay from './components/CallOverlay';

import api from './lib/api';
import { createSocket } from './lib/socket';

// ==========================================
// EMPTY WORKSPACE - DESKTOP / TABLET
// ==========================================

function EmptyWorkspace() {
  return (
    <div className="hidden min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden bg-[#f4f8f7] md:flex">
      <div className="w-full max-w-md px-6 text-center">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-[30px] bg-white text-teal-600 shadow-soft sm:h-28 sm:w-28">
          <span className="absolute -right-2 -top-2 h-7 w-7 rounded-full border-4 border-[#f4f8f7] bg-emerald-400" />

          <MessageCircle
            size={44}
            strokeWidth={1.6}
          />

          <span className="absolute -bottom-2 -left-2 flex h-9 w-9 items-center justify-center rounded-xl border-4 border-[#f4f8f7] bg-[#d7f6eb] text-teal-700">
            <ShieldCheck size={17} />
          </span>
        </div>

        <h2 className="mt-7 font-display text-xl font-extrabold tracking-tight text-slate-800 sm:mt-8 sm:text-2xl">
          Votre espace, vos conversations.
        </h2>

        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-400">
          Choisissez une discussion dans la liste ou démarrez une nouvelle conversation pour envoyer votre premier message.
        </p>

        <div className="mt-7 inline-flex max-w-full items-center gap-2 rounded-full border border-white bg-white/80 px-4 py-2 text-xs font-semibold text-slate-500 shadow-sm">
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
          <span>Messagerie sécurisée par connexion</span>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// CONNECTION PLACEHOLDER
// ==========================================

function ConnectionWorkspace({
  onBack,
  socketStatus
}) {
  const isConnecting = socketStatus === 'connecting';

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col items-center justify-center overflow-hidden bg-[#0b141a] px-6 text-center text-white">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#202c33] text-emerald-400">
        {isConnecting ? (
          <LoaderCircle
            size={30}
            className="animate-spin"
          />
        ) : (
          <WifiOff size={30} />
        )}
      </div>

      <h2 className="mt-5 text-lg font-extrabold">
        {isConnecting
          ? 'Connexion au serveur…'
          : 'Connexion interrompue'}
      </h2>

      <p className="mt-2 max-w-xs text-sm leading-6 text-slate-400">
        {isConnecting
          ? 'Préparation de votre conversation. Veuillez patienter.'
          : 'La messagerie attend la connexion au serveur.'}
      </p>

      <button
        type="button"
        onClick={onBack}
        className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-emerald-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-400 active:scale-95"
      >
        <ArrowLeft size={16} />
        Retour aux conversations
      </button>
    </section>
  );
}

// ==========================================
// GLOBAL INCOMING CALL NOTIFICATION
// ==========================================

function IncomingCallNotification({
  call,
  onOpen
}) {
  if (!call || call.mode !== 'incoming') {
    return null;
  }

  const callerName =
    call.caller?.display_name ||
    call.caller?.username ||
    'Un contact';

  const isVideo = call.callType === 'video';

  return (
    <div
      className="fixed left-3 right-3 top-3 z-[110] w-auto animate-fade-in sm:left-auto sm:right-4 sm:top-4 sm:w-[min(360px,calc(100vw-32px))]"
      style={{
        top: 'max(12px, env(safe-area-inset-top))'
      }}
    >
      <button
        type="button"
        onClick={onOpen}
        className="
          flex min-h-[76px] w-full min-w-0
          items-center gap-3 rounded-2xl
          border border-emerald-400/20
          bg-[#17252b]/95 p-3 text-left
          text-white shadow-[0_15px_55px_rgba(0,0,0,0.4)]
          backdrop-blur-xl transition
          hover:bg-[#20343b] active:scale-[0.98]
          sm:p-4
        "
      >
        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 sm:h-12 sm:w-12">
          {isVideo ? (
            <Video size={21} />
          ) : (
            <PhoneIncoming size={21} />
          )}

          <span className="absolute -right-1 -top-1 h-3 w-3 animate-pulse rounded-full border-2 border-[#17252b] bg-emerald-400" />
        </span>

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-extrabold">
            {callerName}
          </span>

          <span className="mt-1 block text-xs text-emerald-400">
            Appel {isVideo ? 'vidéo' : 'audio'} entrant…
          </span>

          <span className="mt-1 block text-[10px] text-slate-400">
            Appuyez pour afficher l'appel
          </span>
        </span>

        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
          <PhoneIncoming size={17} />
        </span>
      </button>
    </div>
  );
}

// ==========================================
// APP SHELL
// ==========================================

function AppShell() {
  const { user, logout } = useAuth();

  // ========================================
  // STATES
  // ========================================

  const [socket, setSocket] = useState(null);

  const [socketStatus, setSocketStatus] = useState(
    'connecting'
  );

  const [conversations, setConversations] = useState([]);

  const [activeId, setActiveId] = useState(null);

  const [presence, setPresence] = useState({});

  const [activeCall, setActiveCall] = useState(null);

  const [showIncomingCall, setShowIncomingCall] =
    useState(true);

  // ========================================
  // REFS
  // ========================================

  const mountedRef = useRef(false);

  const socketRef = useRef(null);

  const activeCallRef = useRef(null);

  // Shared audio context for call ringtones.
  const ringtoneContextRef = useRef(null);

  // ========================================
  // AUDIO CONTEXT
  // ========================================

  const unlockRingtoneAudio = useCallback(() => {
    if (typeof window === 'undefined') {
      return null;
    }

    const AudioContextClass =
      window.AudioContext ||
      window.webkitAudioContext;

    if (!AudioContextClass) {
      console.warn(
        '[CALL AUDIO] Web Audio API unavailable.'
      );

      return null;
    }

    try {
      let context = ringtoneContextRef.current;

      if (!context || context.state === 'closed') {
        context = new AudioContextClass();

        ringtoneContextRef.current = context;

        console.log(
          '[CALL AUDIO] AudioContext initialized.'
        );
      }

      if (context.state === 'suspended') {
        context.resume().catch(error => {
          console.warn(
            '[CALL AUDIO] AudioContext resume failed:',
            error
          );
        });
      }

      return context;
    } catch (error) {
      console.error(
        '[CALL AUDIO] Initialization error:',
        error
      );

      return null;
    }
  }, []);

  // ========================================
  // UNLOCK AUDIO ON USER INTERACTION
  // ========================================

  useEffect(() => {
    const handleAudioInteraction = () => {
      unlockRingtoneAudio();
    };

    document.addEventListener(
      'pointerdown',
      handleAudioInteraction,
      true
    );

    document.addEventListener(
      'keydown',
      handleAudioInteraction,
      true
    );

    document.addEventListener(
      'touchstart',
      handleAudioInteraction,
      true
    );

    return () => {
      document.removeEventListener(
        'pointerdown',
        handleAudioInteraction,
        true
      );

      document.removeEventListener(
        'keydown',
        handleAudioInteraction,
        true
      );

      document.removeEventListener(
        'touchstart',
        handleAudioInteraction,
        true
      );

      const context = ringtoneContextRef.current;

      ringtoneContextRef.current = null;

      if (context && context.state !== 'closed') {
        context.close().catch(error => {
          console.warn(
            '[CALL AUDIO] Context close:',
            error
          );
        });
      }
    };
  }, [unlockRingtoneAudio]);

  // ========================================
  // KEEP ACTIVE CALL REF SYNCHRONIZED
  // ========================================

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  // ========================================
  // REFRESH CONVERSATIONS
  // ========================================

  const refreshConversations = useCallback(async () => {
    const { data } = await api.get('/conversations');

    const latest = data.conversations || [];

    if (mountedRef.current) {
      setConversations(latest);
    }

    return latest;
  }, []);

  // ========================================
  // CLOSE ACTIVE CALL
  // ========================================

  const closeCall = useCallback(() => {
    activeCallRef.current = null;

    setActiveCall(null);

    setShowIncomingCall(true);
  }, []);

  // ========================================
  // SOCKET INITIALIZATION
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    let active = true;
    let client = null;
    let handlers = null;

    const initialize = () => {
      refreshConversations().catch(error => {
        console.error(
          '[APP] Load conversations:',
          error
        );
      });

      const token = localStorage.getItem(
        'novachat_token'
      );

      if (!token) {
        console.warn(
          '[SOCKET] Authentication token not found.'
        );

        setSocketStatus('disconnected');

        return;
      }

      client = createSocket(token);

      socketRef.current = client;

      if (active) {
        setSocket(client);

        setSocketStatus(
          client.connected
            ? 'connected'
            : 'connecting'
        );
      }

      // ======================================
      // CONNECT
      // ======================================

      const handleConnect = () => {
        if (!active) return;

        console.log(
          '[Socket.IO] Connected:',
          client.id
        );

        setSocketStatus('connected');

        refreshConversations().catch(error => {
          console.error(
            '[SOCKET] Refresh after reconnect:',
            error
          );
        });
      };

      // ======================================
      // DISCONNECT
      // ======================================

      const handleDisconnect = reason => {
        if (!active) return;

        console.warn(
          '[Socket.IO] Disconnected:',
          reason
        );

        setSocketStatus('disconnected');
      };

      // ======================================
      // CONNECTION ERROR
      // ======================================

      const handleConnectError = error => {
        if (!active) return;

        console.error(
          '[Socket.IO] Connection error:',
          error.message
        );

        setSocketStatus('disconnected');
      };

      // ======================================
      // PRESENCE UPDATE
      // ======================================

      const handlePresenceUpdate = payload => {
        if (!active || !payload?.userId) return;

        setPresence(current => ({
          ...current,
          [payload.userId]: Boolean(payload.online)
        }));
      };

      // ======================================
      // NEW MESSAGE
      // ======================================

      const handleNewMessage = () => {
        if (!active) return;

        refreshConversations().catch(error => {
          console.error(
            '[SOCKET] Refresh conversations:',
            error
          );
        });
      };

      // ======================================
      // INCOMING CALL
      // ======================================

      const handleIncomingCall = payload => {
        if (!active || !payload) return;

        console.log(
          '[CALL] Incoming call:',
          payload.callId
        );

        const currentCall = activeCallRef.current;

        // Ignore duplicate event.
        if (
          currentCall &&
          currentCall.callId &&
          currentCall.callId === payload.callId
        ) {
          console.log(
            '[CALL] Duplicate incoming event ignored.'
          );

          return;
        }

        // Reject another call while one is active.
        if (currentCall) {
          console.warn(
            '[CALL] Another call is already active.'
          );

          client.emit('call:reject', {
            callId: payload.callId,
            targetUserId: payload.caller?.id
          });

          return;
        }

        const incomingCall = {
          ...payload,
          mode: 'incoming'
        };

        activeCallRef.current = incomingCall;

        setActiveCall(incomingCall);

        setShowIncomingCall(true);
      };

      // ======================================
      // REGISTER LISTENERS
      // ======================================

      handlers = {
        handleConnect,
        handleDisconnect,
        handleConnectError,
        handlePresenceUpdate,
        handleNewMessage,
        handleIncomingCall
      };

      client.on('connect', handleConnect);

      client.on('disconnect', handleDisconnect);

      client.on('connect_error', handleConnectError);

      client.on(
        'presence:update',
        handlePresenceUpdate
      );

      client.on('message:new', handleNewMessage);

      client.on('message:updated', handleNewMessage);

      client.on('call:incoming', handleIncomingCall);

      if (client.connected) {
        handleConnect();
      }
    };

    initialize();

    // ========================================
    // CLEANUP
    // ========================================

    return () => {
      active = false;

      mountedRef.current = false;

      if (client && handlers) {
        client.off(
          'connect',
          handlers.handleConnect
        );

        client.off(
          'disconnect',
          handlers.handleDisconnect
        );

        client.off(
          'connect_error',
          handlers.handleConnectError
        );

        client.off(
          'presence:update',
          handlers.handlePresenceUpdate
        );

        client.off(
          'message:new',
          handlers.handleNewMessage
        );

        client.off(
          'message:updated',
          handlers.handleNewMessage
        );

        client.off(
          'call:incoming',
          handlers.handleIncomingCall
        );

        client.disconnect();

        if (socketRef.current === client) {
          socketRef.current = null;
        }
      }
    };
  }, [refreshConversations]);

  // ==========================================
  // JOIN ACTIVE CONVERSATION
  // ==========================================

  useEffect(() => {
    if (!socket || !activeId) return;

    socket.emit('conversation:join', {
      conversationId: activeId
    });
  }, [socket, activeId]);

  // ==========================================
  // ACTIVE CONVERSATION
  // ==========================================

  const activeConversation = useMemo(() => {
    return conversations.find(
      item => item.id === activeId
    ) || null;
  }, [conversations, activeId]);

  // ==========================================
  // CREATE CONVERSATION
  // ==========================================

  const createConversation = useCallback(async payload => {
    const { data } = await api.post(
      '/conversations',
      payload
    );

    const latest = await refreshConversations();

    const selected = latest.find(
      item => item.id === data.conversationId
    );

    setActiveId(data.conversationId);

    if (!selected) {
      await refreshConversations();
    }

    return data;
  }, [refreshConversations]);

  // ==========================================
  // START AUDIO / VIDEO CALL
  // ==========================================

  const startCall = useCallback((
    callType,
    conversation
  ) => {
    if (!conversation) return;

    if (conversation.type !== 'direct') {
      console.warn(
        '[CALL] Direct conversations only.'
      );

      return;
    }

    if (!conversation.otherUser?.id) {
      console.warn(
        '[CALL] Target user not found.'
      );

      return;
    }

    if (activeCallRef.current) {
      console.warn(
        '[CALL] Another call is already active.'
      );

      return;
    }

    // Unlock audio directly from the user action.
    unlockRingtoneAudio();

    const outgoingCall = {
      mode: 'outgoing',
      callType,
      conversationId: conversation.id,
      targetUserId: conversation.otherUser.id,
      targetUser: conversation.otherUser
    };

    activeCallRef.current = outgoingCall;

    setActiveCall(outgoingCall);

    setShowIncomingCall(true);

    console.log(
      `[CALL] Starting outgoing ${callType} call.`
    );
  }, [unlockRingtoneAudio]);

  // ==========================================
  // SELECT CONVERSATION
  // ==========================================

  const onSelectConversation = useCallback(conversation => {
    if (!conversation) return;

    setActiveId(conversation.id);

    setConversations(current =>
      current.map(item =>
        item.id === conversation.id
          ? {
              ...item,
              unread_count: 0
            }
          : item
      )
    );
  }, []);

  // ==========================================
  // LOGOUT
  // ==========================================

  const doLogout = useCallback(() => {
    const client = socketRef.current;

    const currentCall = activeCallRef.current;

    if (
      currentCall &&
      currentCall.mode === 'outgoing' &&
      currentCall.callId &&
      currentCall.targetUserId
    ) {
      client?.emit('call:end', {
        callId: currentCall.callId,
        targetUserId: currentCall.targetUserId
      });
    }

    if (client) {
      client.disconnect();
    }

    socketRef.current = null;

    activeCallRef.current = null;

    setActiveCall(null);

    setSocket(null);

    logout();
  }, [logout]);

  // ==========================================
  // OPEN INCOMING CALL NOTIFICATION
  // ==========================================

  const openIncomingCall = useCallback(() => {
    setShowIncomingCall(false);
  }, []);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main
      className="
        relative isolate
        h-[100dvh] min-h-0
        w-full min-w-0 max-w-full
        overflow-hidden overscroll-none
        bg-[#0f4c2e] p-0
        md:p-3 lg:p-4
      "
      style={{
        height: '100dvh',
        width: '100%',
        maxWidth: '100vw',
        overflowX: 'clip'
      }}
    >
      {/* MAIN APPLICATION */}
      <div
        className="
          mx-auto flex
          h-full min-h-0
          w-full min-w-0 max-w-[1600px]
          overflow-hidden
          bg-white
          md:rounded-[15px]
          md:shadow-[0_20px_75px_rgba(20,55,63,.1)]
        "
      >
        {/* SIDEBAR */}
        <Sidebar
          user={user}
          conversations={conversations}
          activeId={activeId}
          onSelect={onSelectConversation}
          presence={presence}
          onLogout={doLogout}
          onCreateConversation={createConversation}
          mobileHidden={Boolean(activeConversation)}
        />

        {/* CHAT OR EMPTY WORKSPACE */}
        {activeConversation ? (
          socket ? (
            <div className="flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
              <ChatWindow
                key={activeConversation.id}
                conversation={activeConversation}
                socket={socket}
                presence={presence}
                onBack={() => setActiveId(null)}
                onStartCall={startCall}
              />
            </div>
          ) : (
            <ConnectionWorkspace
              onBack={() => setActiveId(null)}
              socketStatus={socketStatus}
            />
          )
        ) : (
          <EmptyWorkspace />
        )}
      </div>

      {/* SOCKET STATUS - DESKTOP */}
      <div
        className={`
          fixed bottom-5 right-5 z-30
          hidden items-center gap-2
          rounded-full border border-white
          bg-white/90 px-3 py-2
          text-[10px] font-bold shadow-lg
          backdrop-blur sm:flex
          ${
            socketStatus === 'connected'
              ? 'text-emerald-700'
              : 'text-amber-700'
          }
        `}
      >
        {socketStatus === 'connected' ? (
          <Wifi size={13} />
        ) : (
          <LoaderCircle
            size={13}
            className="animate-spin"
          />
        )}

        {socketStatus === 'connected'
          ? 'CONNECTÉ'
          : 'RECONNEXION…'}
      </div>

      {/* INCOMING CALL NOTIFICATION */}
      {activeCall?.mode === 'incoming' &&
        showIncomingCall && (
          <IncomingCallNotification
            call={activeCall}
            onOpen={openIncomingCall}
          />
        )}

      {/* GLOBAL CALL OVERLAY */}
      {activeCall && socket && (
        <CallOverlay
          key={
            activeCall.callId ||
            `${activeCall.mode}-${activeCall.conversationId || activeCall.caller?.id || activeCall.targetUserId}`
          }
          socket={socket}
          call={activeCall}
          onClose={closeCall}
          ringtoneContext={ringtoneContextRef.current}
        />
      )}
    </main>
  );
}

// ==========================================
// APP ROOT
// ==========================================

export default function App() {
  const { user, checking } = useAuth();

  if (checking) {
    return (
      <div
        className="
          flex h-[100dvh] min-h-0
          w-full max-w-full
          items-center justify-center
          overflow-hidden bg-[#f0f6f5]
        "
      >
        <div className="flex max-w-[90vw] items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-soft">
          <span className="h-8 w-8 shrink-0 animate-pulse rounded-xl bg-teal-100" />

          <span className="text-sm font-bold text-slate-500">
            Ouverture de NovaChat…
          </span>
        </div>
      </div>
    );
  }

  return user ? <AppShell /> : <AuthScreen />;
}