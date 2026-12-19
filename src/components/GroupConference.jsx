import {
    useCallback,
    useEffect,
    useRef,
    useState
  } from 'react';
  
  import { JaaSMeeting } from '@jitsi/react-sdk';
  
  import {
    X,
    LoaderCircle,
    AlertTriangle,
    Video,
    Users,
    MonitorUp,
    RefreshCw,
    CheckCircle2,
    Sparkles,
    Shield,
    PhoneOff,
    Wifi
  } from 'lucide-react';
  
  import api from '../lib/api';
  
  // ==========================================
  // JAAS CONFIGURATION
  // ==========================================
  
  const JAAS_CONFIG = {
    startWithAudioMuted: false,
    startWithVideoMuted: false,
    disableDeepLinking: true,
    prejoinConfig: {
      enabled: true
    }
  };
  
  // ==========================================
  // HELPERS
  // ==========================================
  
  function getErrorMessage(error, fallback = 'Une erreur est survenue.') {
    if (typeof error === 'string' && error.trim()) {
      return error;
    }
  
    return (
      error?.response?.data?.message ||
      error?.message ||
      error?.error?.message ||
      fallback
    );
  }
  
  // ==========================================
  // GROUP CONFERENCE
  // ==========================================
  
  export default function GroupConference({
    conversation,
    socket,
    conferenceId,
    isInitiator,
    onClose
  }) {
    const apiRef = useRef(null);
    const onCloseRef = useRef(onClose);
  
    const closedRef = useRef(false);
    const closingRef = useRef(false);
    const invitationSentRef = useRef(false);
  
    const [credentials, setCredentials] = useState(null);
  
    const [loading, setLoading] = useState(true);
    const [joined, setJoined] = useState(false);
  
    const [retryKey, setRetryKey] = useState(0);
  
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
  
    // ==========================================
    // KEEP LATEST onClose
    // ==========================================
  
    useEffect(() => {
      onCloseRef.current = onClose;
    }, [onClose]);
  
    // ==========================================
    // CLOSE ONCE
    // ==========================================
  
    const closeOnce = useCallback(() => {
      if (closedRef.current) return;
  
      closedRef.current = true;
      closingRef.current = true;
  
      onCloseRef.current?.();
    }, []);
  
    // ==========================================
    // GET JAAS TOKEN
    // ==========================================
  
    useEffect(() => {
      let cancelled = false;
  
      async function prepareConference() {
        try {
          if (!conversation?.id || !conferenceId) {
            throw new Error(
              'Identifiant du groupe ou de conférence manquant.'
            );
          }
  
          setLoading(true);
          setCredentials(null);
          setError('');
          setNotice('');
          setJoined(false);
  
          console.log('[JAAS] Requesting conference token...');
  
          const response = await api.post(
            `/jaas/conversations/${conversation.id}/token`,
            {
              conferenceId
            }
          );
  
          const data = response?.data;
  
          if (
            !data?.success ||
            data?.provider !== 'jaas' ||
            typeof data?.token !== 'string' ||
            !data.token.trim() ||
            typeof data?.appId !== 'string' ||
            !data.appId.trim() ||
            typeof data?.roomName !== 'string' ||
            !data.roomName.trim()
          ) {
            throw new Error(
              data?.message ||
              'Le serveur n’a pas retourné les informations JaaS nécessaires.'
            );
          }
  
          if (cancelled) return;
  
          console.log('[JAAS] Credentials received:', {
            appId: data.appId,
            roomName: data.roomName,
            expiresAt: data.expiresAt
          });
  
          closedRef.current = false;
          closingRef.current = false;
  
          setCredentials(data);
        } catch (err) {
          console.error('[JAAS TOKEN ERROR]', err);
  
          if (!cancelled) {
            setError(
              getErrorMessage(
                err,
                'Impossible de préparer la conférence JaaS.'
              )
            );
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      }
  
      prepareConference();
  
      return () => {
        cancelled = true;
      };
    }, [
      conversation?.id,
      conferenceId,
      retryKey
    ]);
  
    // ==========================================
    // INVITE GROUP MEMBERS
    // ==========================================
  
    useEffect(() => {
      if (!credentials || !isInitiator) {
        return undefined;
      }
  
      if (!socket) {
        setNotice(
          'Conférence préparée, mais Socket.IO est indisponible.'
        );
  
        return undefined;
      }
  
      let cancelled = false;
      let finished = false;
      let timer = null;
  
      const finish = result => {
        if (finished || cancelled) return;
  
        finished = true;
  
        if (timer) {
          clearTimeout(timer);
        }
  
        if (!result?.ok) {
          setNotice(
            result?.message ||
            'Les invitations n’ont pas pu être confirmées par le serveur.'
          );
  
          return;
        }
  
        if (Number(result.sent) === 0) {
          setNotice(
            'Conférence ouverte. Aucun autre membre connecté pour le moment.'
          );
  
          return;
        }
  
        setNotice(
          `${result.sent} membre(s) invité(s) à rejoindre la conférence.`
        );
      };
  
      const sendInvitation = () => {
        if (cancelled || invitationSentRef.current) {
          return;
        }
  
        invitationSentRef.current = true;
  
        timer = setTimeout(() => {
          finish({
            ok: false,
            message: 'Le serveur ne répond pas à l’invitation.'
          });
        }, 10000);
  
        socket.emit(
          'group-call:invite',
          {
            conversationId: conversation.id,
            conferenceId
          },
          finish
        );
      };
  
      if (socket.connected) {
        sendInvitation();
      } else {
        setNotice(
          'En attente de la connexion Socket.IO pour envoyer les invitations...'
        );
  
        socket.on('connect', sendInvitation);
      }
  
      return () => {
        cancelled = true;
  
        socket.off('connect', sendInvitation);
  
        if (timer) {
          clearTimeout(timer);
        }
      };
    }, [
      credentials,
      isInitiator,
      socket,
      conversation?.id,
      conferenceId
    ]);
  
    // ==========================================
    // JAAS API READY
    // ==========================================
  
    const handleApiReady = useCallback(externalApi => {
      if (!externalApi) {
        console.error('[JAAS] External API unavailable.');
        setError('Impossible de charger l’API vidéo JaaS.');
        return;
      }
  
      apiRef.current = externalApi;
  
      console.log('[JAAS] Meeting API ready.');
  
      externalApi.addListener(
        'videoConferenceJoined',
        event => {
          console.log('[JAAS] Joined conference:', {
            roomName: event?.roomName,
            displayName: event?.displayName
          });
  
          setJoined(true);
          setError('');
          setNotice('');
        }
      );
  
      externalApi.addListener(
        'videoConferenceLeft',
        () => {
          console.log('[JAAS] Conference left.');
  
          if (!closingRef.current) {
            closeOnce();
          }
        }
      );
  
      externalApi.addListener(
        'errorOccurred',
        event => {
          console.error('[JAAS MEETING ERROR]', event);
  
          const message = getErrorMessage(
            event,
            'Une erreur est survenue pendant la conférence JaaS.'
          );
  
          const isAuthenticationError =
            /auth|authentication|authentification|not authorized|unauthorized/i
              .test(message);
  
          if (event?.isFatal || isAuthenticationError) {
            setJoined(false);
            setError(message);
          } else {
            setNotice(message);
          }
        }
      );
  
      externalApi.addListener(
        'participantJoined',
        event => {
          console.log(
            '[JAAS] Participant joined:',
            event?.displayName || event?.id
          );
        }
      );
  
      externalApi.addListener(
        'participantLeft',
        event => {
          console.log(
            '[JAAS] Participant left:',
            event?.displayName || event?.id
          );
        }
      );
    }, [closeOnce]);
  
    // ==========================================
    // IFRAME CONFIGURATION
    // ==========================================
  
    const configureIframe = useCallback(iframe => {
      if (!iframe) return;
  
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.minHeight = '100%';
      iframe.style.border = '0';
      iframe.style.backgroundColor = '#020617';
  
      iframe.setAttribute(
        'allow',
        [
          'camera',
          'microphone',
          'fullscreen',
          'display-capture',
          'autoplay',
          'clipboard-write'
        ].join('; ')
      );
  
      iframe.setAttribute('allowfullscreen', 'true');
      iframe.setAttribute('loading', 'eager');
    }, []);
  
    // ==========================================
    // RETRY
    // ==========================================
  
    const retryConnection = useCallback(() => {
      try {
        apiRef.current?.executeCommand('hangup');
      } catch (err) {
        console.warn(
          '[JAAS] Hangup before retry:',
          err?.message
        );
      }
  
      apiRef.current = null;
  
      closedRef.current = false;
      closingRef.current = false;
      invitationSentRef.current = false;
  
      setError('');
      setNotice('');
      setJoined(false);
      setCredentials(null);
      setLoading(true);
  
      setRetryKey(value => value + 1);
    }, []);
  
    // ==========================================
    // LEAVE CONFERENCE
    // ==========================================
  
    const leaveConference = useCallback(() => {
      if (closedRef.current) return;
  
      closingRef.current = true;
  
      try {
        apiRef.current?.executeCommand('hangup');
      } catch (err) {
        console.warn(
          '[JAAS] Leave warning:',
          err?.message
        );
      }
  
      apiRef.current = null;
  
      closeOnce();
    }, [closeOnce]);
  
    // ==========================================
    // RENDER
    // ==========================================
  
    return (
      <div className="fixed inset-0 z-[100] flex flex-col bg-[#0b141a] text-slate-100">
  
        {/* Ambient glow */}
        <div className="pointer-events-none absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 right-1/4 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />
  
        {/* ==================================== */}
        {/* HEADER */}
        {/* ==================================== */}
        <header className="relative z-50 flex h-16 shrink-0 items-center justify-between border-b border-white/5 bg-[#202c33] px-3 sm:px-5">
  
          <div className="flex min-w-0 items-center gap-3">
  
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/25">
              <Video size={19} strokeWidth={2.5} />
  
              {joined && (
                <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#202c33] bg-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-900" />
                </span>
              )}
            </div>
  
            <div className="min-w-0">
              <h2 className="truncate text-sm font-extrabold tracking-tight text-white sm:text-[15px]">
                {conversation?.displayName || 'Conférence de groupe'}
              </h2>
  
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Sparkles size={10} className="text-emerald-400" />
                NovaChat · Conférence JaaS
              </p>
            </div>
          </div>
  
          <div className="flex items-center gap-2 sm:gap-3">
  
            {joined && (
              <span className="hidden items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-[11px] font-bold text-emerald-400 ring-1 ring-emerald-500/30 sm:inline-flex">
                <Wifi size={12} />
                Connecté
              </span>
            )}
  
            {joined && (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 sm:hidden">
                <CheckCircle2 size={15} />
              </span>
            )}
  
            <button
              type="button"
              onClick={leaveConference}
              className="group flex h-10 items-center gap-2 rounded-xl bg-rose-500/10 px-3 text-xs font-bold text-rose-400 ring-1 ring-rose-500/20 transition-all hover:bg-rose-500 hover:text-white active:scale-95 sm:px-4"
              title="Quitter la conférence"
              aria-label="Quitter la conférence"
            >
              <PhoneOff
                size={15}
                className="transition-transform group-hover:rotate-12"
              />
              <span className="hidden sm:inline">Quitter</span>
            </button>
  
          </div>
        </header>
  
        {/* ==================================== */}
        {/* LOADING */}
        {/* ==================================== */}
        {loading && (
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-6">
            <div className="relative max-w-sm text-center animate-fade-in">
  
              <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
                <span className="absolute inset-2 rounded-full bg-emerald-500/15" />
                <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30">
                  <Video size={24} strokeWidth={2.5} />
                </span>
              </div>
  
              <h3 className="mt-6 font-display text-lg font-extrabold tracking-tight text-white">
                Préparation de la conférence
              </h3>
  
              <p className="mt-2 flex items-center justify-center gap-2 text-sm text-slate-300">
                <LoaderCircle size={14} className="animate-spin text-emerald-400" />
                Génération du jeton sécurisé JaaS…
              </p>
  
              <div className="mt-4 flex justify-center gap-1.5">
                <span className="h-1.5 w-8 rounded-full bg-emerald-500" />
                <span className="h-1.5 w-8 animate-pulse rounded-full bg-emerald-500/50" />
                <span className="h-1.5 w-8 rounded-full bg-emerald-500/20" />
              </div>
  
              <div className="mt-8 inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-[10px] font-semibold text-slate-400 ring-1 ring-white/10">
                <Shield size={11} className="text-emerald-400" />
                Connexion chiffrée de bout en bout
              </div>
            </div>
          </div>
        )}
  
        {/* ==================================== */}
        {/* TOKEN ERROR */}
        {/* ==================================== */}
        {!loading && error && !credentials && (
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
  
            <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-[#202c33] p-6 shadow-2xl ring-1 ring-rose-500/20 animate-scale-in sm:p-8">
  
              <div className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-rose-500/20 blur-3xl" />
  
              <div className="relative">
  
                <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-rose-500/20" />
                  <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-lg shadow-rose-500/30">
                    <AlertTriangle size={24} />
                  </span>
                </div>
  
                <h3 className="mt-5 text-center font-display text-lg font-extrabold tracking-tight text-white">
                  Conférence indisponible
                </h3>
  
                <p className="mt-3 break-words rounded-2xl bg-rose-500/10 p-3 text-center text-sm leading-6 text-rose-200 ring-1 ring-rose-500/20">
                  {error}
                </p>
  
                <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
  
                  <button
                    onClick={leaveConference}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/20 active:scale-95"
                    type="button"
                  >
                    <X size={15} />
                    Fermer
                  </button>
  
                  <button
                    onClick={retryConnection}
                    className="group inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-emerald-500/25 transition-all hover:bg-emerald-400 hover:shadow-xl active:scale-95"
                    type="button"
                  >
                    <RefreshCw
                      size={15}
                      className="transition-transform group-hover:rotate-180"
                    />
                    Réessayer
                  </button>
  
                </div>
              </div>
            </div>
          </div>
        )}
  
        {/* ==================================== */}
        {/* JAAS MEETING */}
        {/* ==================================== */}
        {!loading && credentials && (
          <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0b141a]">
  
            {/* INVITATION NOTICE */}
            {notice && (
              <div className="absolute left-3 right-3 top-3 z-40 mx-auto flex max-w-2xl items-center gap-2.5 rounded-2xl bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-100 shadow-2xl ring-1 ring-amber-400/30 backdrop-blur-xl animate-fade-in">
  
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-500/25 text-amber-300">
                  <Users size={14} />
                </span>
  
                <span className="flex-1">{notice}</span>
  
                <button
                  type="button"
                  onClick={() => setNotice('')}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-amber-200 transition hover:bg-amber-500/20 hover:text-white active:scale-95"
                  aria-label="Fermer"
                >
                  <X size={13} />
                </button>
  
              </div>
            )}
  
            <div className="h-full w-full">
              <JaaSMeeting
                key={`${credentials.appId}-${credentials.roomName}-${retryKey}`}
                appId={credentials.appId}
                roomName={credentials.roomName}
                jwt={credentials.token}
                lang="fr"
                configOverwrite={JAAS_CONFIG}
                userInfo={{
                  displayName:
                    credentials.participant?.displayName ||
                    'Membre NovaChat'
                }}
                onApiReady={handleApiReady}
                onReadyToClose={closeOnce}
                getIFrameRef={configureIframe}
              />
            </div>
  
            {/* CONNECTION STATUS */}
            {!joined && !error && (
              <div className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2 animate-fade-in">
                <div className="flex items-center gap-2.5 rounded-2xl bg-[#111b21]/95 px-4 py-2.5 text-xs font-semibold text-slate-200 shadow-2xl ring-1 ring-white/10 backdrop-blur-xl">
  
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
  
                  <LoaderCircle
                    size={13}
                    className="animate-spin text-emerald-400"
                  />
  
                  Connexion à la salle JaaS…
                </div>
              </div>
            )}
  
            {/* FATAL ERROR */}
            {error && credentials && (
              <div className="absolute inset-x-3 bottom-16 z-40 mx-auto max-w-lg animate-scale-in">
                <div className="relative overflow-hidden rounded-3xl bg-[#111b21]/95 p-4 shadow-2xl ring-1 ring-rose-500/30 backdrop-blur-xl">
  
                  <div className="pointer-events-none absolute -right-16 -top-16 h-32 w-32 rounded-full bg-rose-500/20 blur-2xl" />
  
                  <div className="relative flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-lg shadow-rose-500/30">
                      <AlertTriangle size={20} />
                    </span>
  
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-white">
                        Erreur de connexion
                      </p>
                      <p className="mt-1 break-words text-xs leading-5 text-rose-200">
                        {error}
                      </p>
                    </div>
                  </div>
  
                  <div className="relative mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
                    <button
                      onClick={leaveConference}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20 active:scale-95"
                      type="button"
                    >
                      <X size={13} />
                      Fermer
                    </button>
  
                    <button
                      onClick={retryConnection}
                      className="group inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-500/25 transition-all hover:bg-emerald-400 hover:shadow-xl active:scale-95"
                      type="button"
                    >
                      <RefreshCw
                        size={13}
                        className="transition-transform group-hover:rotate-180"
                      />
                      Réessayer
                    </button>
                  </div>
                </div>
              </div>
            )}
  
            {/* SCREENSHARE INFO */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden sm:block">
              <div className="flex items-center gap-2 rounded-xl bg-[#111b21]/85 px-3 py-2 text-[10px] font-semibold text-slate-300 ring-1 ring-white/10 backdrop-blur-xl">
                <MonitorUp size={12} className="text-emerald-400" />
                Partage d’écran disponible dans les commandes JaaS.
              </div>
            </div>
  
          </div>
        )}
      </div>
    );
  }