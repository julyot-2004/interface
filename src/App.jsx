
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
  Video
} from 'lucide-react';

import { useAuth } from './context/AuthContext';

import AuthScreen from './components/AuthScreen';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import CallOverlay from './components/CallOverlay';

import api from './lib/api';
import { createSocket } from './lib/socket';

// ==========================================
// EMPTY WORKSPACE
// ==========================================

function EmptyWorkspace() {
  return (
    <div className="hidden min-w-0 flex-1 items-center justify-center bg-[#f4f8f7]">
      <div className="max-w-md px-8 text-center">

        <div className="relative mx-auto flex h-28 w-28 items-center justify-center rounded-[34px] bg-white text-teal-600 shadow-soft">

          <div className="absolute -right-2 -top-2 h-7 w-7 rounded-full border-4 border-[#f4f8f7] bg-emerald-400" />

          <MessageCircle
            size={45}
            strokeWidth={1.6}
          />

          <span className="absolute -bottom-2 -left-2 flex h-9 w-9 items-center justify-center rounded-xl border-4 border-[#f4f8f7] bg-[#d7f6eb] text-teal-700">
            <ShieldCheck size={17} />
          </span>
        </div>

        <h2 className="mt-8 font-display text-2xl font-extrabold tracking-tight text-slate-800">
          Votre espace, vos conversations.
        </h2>

        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-slate-400">
          Choisissez une discussion dans la liste ou démarrez une nouvelle conversation pour envoyer votre premier message.
        </p>

        <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-white bg-white/80 px-4 py-2 text-xs font-semibold text-slate-500 shadow-sm">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Messagerie sécurisée par connexion
        </div>
      </div>
    </div>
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
    <div className="fixed right-4 top-4 z-[110] w-[min(360px,calc(100vw-32px))] animate-fade-in">

      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-2xl border border-emerald-400/20 bg-[#17252b]/95 p-4 text-left text-white shadow-[0_15px_55px_rgba(0,0,0,0.4)] backdrop-blur-xl transition hover:bg-[#20343b] active:scale-[0.98]"
      >

        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">

          {isVideo ? (
            <Video size={22} />
          ) : (
            <PhoneIncoming size={22} />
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

  // Shared Web Audio context.
  // Used by CallOverlay for outgoing ringback
  // and incoming ringtone.
  const ringtoneContextRef = useRef(null);

  // ========================================
  // AUDIO CONTEXT INITIALIZATION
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

      // Create the context only once.
      if (!context || context.state === 'closed') {
        context = new AudioContextClass();

        ringtoneContextRef.current = context;

        console.log(
          '[CALL AUDIO] AudioContext initialized.'
        );
      }

      // Resume when browser suspended it.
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

      // Close the shared audio context when
      // the authenticated application unmounts.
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
  // UPDATE ACTIVE CALL
  // ========================================

  const updateActiveCall = useCallback(nextCall => {
    activeCallRef.current = nextCall;

    setActiveCall(nextCall);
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
  // GLOBAL SOCKET LISTENERS
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    let active = true;

    let client = null;

    // Store handlers for precise cleanup.
    let handlers = null;

    const initialize = () => {
      // Load conversations.
      refreshConversations().catch(error => {
        console.error(
          '[APP] Load conversations:',
          error
        );
      });

      // Authentication token.
      const token = localStorage.getItem(
        'novachat_token'
      );

      if (!token) {
        console.warn(
          '[SOCKET] Authentication token not found.'
        );

        return;
      }

      // Create Socket.IO connection.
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
      // SOCKET CONNECT
      // ======================================

      const handleConnect = () => {
        if (!active) return;

        console.log(
          '[Socket.IO] Connected:',
          client.id
        );

        setSocketStatus('connected');

        // Refresh conversations after reconnect.
        refreshConversations().catch(error => {
          console.error(
            '[SOCKET] Refresh after reconnect:',
            error
          );
        });
      };

      // ======================================
      // SOCKET DISCONNECT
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
      // SOCKET ERROR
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
      // GLOBAL CALL RECEIVER
      // ======================================

      const handleIncomingCall = payload => {
        if (!active || !payload) return;

        console.log(
          '[CALL] Incoming call:',
          payload.callId
        );

        const currentCall = activeCallRef.current;

        // Ignore duplicate event for the same call.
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

        // If another call is already active,
        // reject the new incoming call.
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

        // Set ref immediately to prevent
        // duplicate simultaneous calls.
        activeCallRef.current = incomingCall;

        setActiveCall(incomingCall);

        setShowIncomingCall(true);
      };

      // ======================================
      // REGISTER SOCKET LISTENERS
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

      // Handle already established connection.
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
        client.off('connect', handlers.handleConnect);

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
  // CURRENT CONVERSATION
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

    // Prevent multiple simultaneous calls.
    if (activeCallRef.current) {
      console.warn(
        '[CALL] Another call is already active.'
      );

      return;
    }

    // IMPORTANT:
    // Unlock the AudioContext directly from the
    // user's call button interaction.
    unlockRingtoneAudio();

    const outgoingCall = {
      mode: 'outgoing',

      callType,

      conversationId: conversation.id,

      targetUserId: conversation.otherUser.id,

      targetUser: conversation.otherUser
    };

    // Update ref synchronously.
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

    // End current outgoing/incoming call if possible.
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

    // The global CallOverlay remains visible.
  }, []);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <main className="relative h-[100dvh] min-h-[500px] overflow-hidden bg-[#0f4c2e] p-0 md:p-3 lg:p-4">

      {/* ==================================== */}
      {/* MAIN APPLICATION */}
      {/* ==================================== */}

      <div className="mx-auto flex h-full max-w-[1600px] overflow-hidden bg-white md:rounded-[15px] md:shadow-[0_20px_75px_rgba(20,55,63,.1)]">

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

        {/* ACTIVE CHAT OR EMPTY WORKSPACE */}

        {activeConversation && socket ? (
          <div className="flex min-w-0 flex-1">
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
          <EmptyWorkspace />
        )}

      </div>

      {/* ==================================== */}
      {/* SOCKET STATUS */}
      {/* ==================================== */}

      <div
        className={`fixed bottom-20 right-5 z-30 hidden items-center gap-2 rounded-full border border-white bg-white/90 px-3 py-2 text-[10px] font-bold shadow-lg backdrop-blur sm:flex ${
          socketStatus === 'connected'
            ? 'text-emerald-700'
            : 'text-amber-700'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            socketStatus === 'connected'
              ? 'bg-emerald-500'
              : 'bg-amber-500'
          }`}
        />

        {socketStatus === 'connected'
          ? 'CONNECTÉ'
          : 'RECONNEXION…'}
      </div>

      {/* ==================================== */}
      {/* GLOBAL INCOMING CALL NOTIFICATION */}
      {/* ==================================== */}

      {activeCall?.mode === 'incoming' &&
        showIncomingCall && (
          <IncomingCallNotification
            call={activeCall}
            onOpen={openIncomingCall}
          />
        )}

      {/* ==================================== */}
      {/* GLOBAL CALL OVERLAY */}
      {/* ==================================== */}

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
      <div className="flex min-h-screen items-center justify-center bg-[#f0f6f5]">

        <div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 shadow-soft">

          <span className="h-8 w-8 animate-pulse rounded-xl bg-teal-100" />

          <span className="text-sm font-bold text-slate-500">
            Ouverture de NovaChat…
          </span>
        </div>
      </div>
    );
  }

  return user ? <AppShell /> : <AuthScreen />;
}
