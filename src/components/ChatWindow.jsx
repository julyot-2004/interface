import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';

import {
  ArrowLeft,
  Video,
  Phone,
  Search,
  X,
  LoaderCircle,
  MessageCircle,
  Users,
  PhoneCall,
  Crown,
  Camera,
  ImagePlus,
  Trash2,
  Save,
  CheckCircle2,
  MoreVertical,
  ChevronDown
} from 'lucide-react';

import Avatar from './Avatar';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import GroupConference from './GroupConference';

import api, { assetUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';

// ==========================================
// DATE HELPERS
// ==========================================

function dayLabel(value) {
  if (!value) return 'Date inconnue';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date inconnue';
  }

  const today = new Date();
  const yesterday = new Date();

  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return 'Aujourd’hui';
  }

  if (date.toDateString() === yesterday.toDateString()) {
    return 'Hier';
  }

  return date.toLocaleDateString([], {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  });
}

// ==========================================
// CONFERENCE ID
// ==========================================

function createConferenceId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 14)}`;
}

// ==========================================
// PROFILE HELPERS
// ==========================================

function firstValue(...values) {
  for (const value of values) {
    if (
      typeof value === 'string' &&
      value.trim()
    ) {
      return value.trim();
    }
  }

  return '';
}

function getProfileId(profile) {
  return (
    profile?.id ??
    profile?.user_id ??
    profile?.userId ??
    profile?.user?.id ??
    null
  );
}

function getProfileName(profile) {
  return firstValue(
    profile?.display_name,
    profile?.displayName,
    profile?.username,
    profile?.name,
    profile?.user?.display_name,
    profile?.user?.displayName,
    profile?.user?.username
  );
}

function getProfileAvatar(profile) {
  return firstValue(
    profile?.avatar_url,
    profile?.avatarUrl,
    profile?.avatar,
    profile?.profile_photo,
    profile?.profile_picture,
    profile?.user?.avatar_url,
    profile?.user?.avatarUrl,
    profile?.user?.profile_photo
  );
}

// ==========================================
// ENRICH MESSAGE WITH SENDER PROFILE
// ==========================================

function enrichMessage(message, user, conversation) {
  if (!message || typeof message !== 'object') {
    return message;
  }

  const senderId = String(
    message.sender_id ??
    message.senderId ??
    message.sender?.id ??
    message.user_id ??
    message.userId ??
    ''
  );

  const currentUserId = String(user?.id ?? '');

  const members = Array.isArray(conversation?.members)
    ? conversation.members
    : [];

  const candidates = [
    ...members,
    conversation?.otherUser,
    user
  ].filter(Boolean);

  let senderProfile = null;

  if (senderId) {
    senderProfile = candidates.find(profile => {
      return String(getProfileId(profile) ?? '') === senderId;
    }) || null;
  }

  if (!senderProfile) {
    senderProfile = message.sender ||
      message.user ||
      null;
  }

  if (
    !senderProfile &&
    conversation?.type !== 'group' &&
    senderId &&
    senderId !== currentUserId
  ) {
    senderProfile = conversation?.otherUser || null;
  }

  if (
    !senderProfile &&
    senderId &&
    senderId === currentUserId
  ) {
    senderProfile = user || null;
  }

  const senderName = firstValue(
    message.sender_name,
    message.senderName,
    message.display_name,
    message.displayName,
    getProfileName(senderProfile),
    senderId === currentUserId ? 'Vous' : 'Utilisateur'
  );

  const senderAvatar = firstValue(
    message.sender_avatar_url,
    message.senderAvatarUrl,
    message.sender_avatar,
    message.senderAvatar,
    message.profile_photo,
    message.profile_picture,
    getProfileAvatar(message.sender),
    getProfileAvatar(message.user),
    getProfileAvatar(senderProfile)
  );

  return {
    ...message,
    sender_name: senderName,
    sender_avatar_url: senderAvatar || null
  };
}

// ==========================================
// EXTRACT UPLOADED IMAGE URL
// ==========================================

function getUploadedFileUrl(data) {
  const file = data?.file;

  const possibleUrl = [
    typeof file === 'string' ? file : '',
    file?.url,
    file?.attachment_url,
    file?.file_url,
    file?.fileUrl,
    file?.publicUrl,
    file?.path,
    file?.location,
    data?.url,
    data?.fileUrl
  ];

  const value = firstValue(...possibleUrl);

  if (!value) return '';

  if (/^https?:\/\//i.test(value)) {
    return value;
  }

  if (
    value.startsWith('/uploads/') ||
    value.startsWith('uploads/')
  ) {
    return value;
  }

  return '';
}

// ==========================================
// CHAT WINDOW
// ==========================================

export default function ChatWindow({
  conversation,
  socket,
  presence = {},
  onBack,
  onStartCall
}) {
  const { user } = useAuth();

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);

  const [typingUsers, setTypingUsers] = useState([]);
  const [notice, setNotice] = useState('');

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [infoOpen, setInfoOpen] = useState(false);

  const [groupConference, setGroupConference] = useState(null);
  const [groupCallInvite, setGroupCallInvite] = useState(null);

  const [groupTitle, setGroupTitle] = useState(
    conversation?.title ||
    conversation?.displayName ||
    ''
  );

  const [groupAvatar, setGroupAvatar] = useState(
    conversation?.avatar_url ||
    conversation?.avatarUrl ||
    null
  );

  const [groupEditOpen, setGroupEditOpen] = useState(false);
  const [groupTitleDraft, setGroupTitleDraft] = useState('');
  const [groupAvatarFile, setGroupAvatarFile] = useState(null);
  const [removeGroupAvatar, setRemoveGroupAvatar] = useState(false);
  const [savingGroupProfile, setSavingGroupProfile] = useState(false);
  const [groupProfileError, setGroupProfileError] = useState('');
  const [groupProfileSuccess, setGroupProfileSuccess] = useState('');

  const listRef = useRef(null);
  const typingTimer = useRef(null);
  const groupAvatarInputRef = useRef(null);

  const conversationId = conversation?.id;
  const other = conversation?.otherUser;
  const isGroup = conversation?.type === 'group';

  const isOnline = other
    ? Boolean(presence[other.id])
    : false;

  // ==========================================
  // CURRENT USER ROLE
  // ==========================================

  const currentMembership = useMemo(() => {
    const members = Array.isArray(conversation?.members)
      ? conversation.members
      : [];

    return members.find(member => {
      return (
        String(getProfileId(member)) === String(user?.id) ||
        String(member.user_id) === String(user?.id)
      );
    }) || null;
  }, [conversation?.members, user?.id]);

  const currentRole = String(
    currentMembership?.member_role || ''
  ).toLowerCase();

  const canManageGroup = Boolean(
    isGroup &&
    (currentRole === 'owner' || currentRole === 'admin')
  );

  // ==========================================
  // ACTIVE CONVERSATION PROFILE
  // ==========================================

  const activeConversation = useMemo(() => {
    return {
      ...conversation,
      title: isGroup ? groupTitle : conversation?.title,
      displayName: isGroup
        ? groupTitle || conversation?.displayName
        : conversation?.displayName,
      avatar_url: isGroup ? groupAvatar : conversation?.avatar_url
    };
  }, [conversation, isGroup, groupTitle, groupAvatar]);

  // ==========================================
  // ENRICH ALL MESSAGES
  // ==========================================

  const messagesWithProfiles = useMemo(() => {
    return messages.map(message =>
      enrichMessage(message, user, activeConversation)
    );
  }, [messages, user, activeConversation]);

  // ==========================================
  // GROUP AVATAR PREVIEW
  // ==========================================

  const groupAvatarPreview = useMemo(() => {
    if (!groupAvatarFile) return '';
    return URL.createObjectURL(groupAvatarFile);
  }, [groupAvatarFile]);

  useEffect(() => {
    return () => {
      if (groupAvatarPreview) {
        URL.revokeObjectURL(groupAvatarPreview);
      }
    };
  }, [groupAvatarPreview]);

  // ==========================================
  // SCROLL TO BOTTOM
  // ==========================================

  const scrollBottom = useCallback((behavior = 'smooth') => {
    requestAnimationFrame(() => {
      if (!listRef.current) return;

      listRef.current.scrollTo({
        top: listRef.current.scrollHeight,
        behavior: behavior === 'instant' ? 'auto' : behavior
      });
    });
  }, []);

  // ==========================================
  // SYNC GROUP PROFILE
  // ==========================================

  useEffect(() => {
    setGroupTitle(
      conversation?.title ||
      conversation?.displayName ||
      ''
    );

    setGroupAvatar(
      conversation?.avatar_url ||
      conversation?.avatarUrl ||
      null
    );
  }, [
    conversation?.id,
    conversation?.title,
    conversation?.displayName,
    conversation?.avatar_url,
    conversation?.avatarUrl
  ]);

  // ==========================================
  // RESET WHEN CONVERSATION CHANGES
  // ==========================================

  useEffect(() => {
    setGroupConference(null);
    setGroupCallInvite(null);
    setNotice('');
    setSearchTerm('');
    setSearchOpen(false);
    setInfoOpen(false);
    setGroupEditOpen(false);
    setReply(null);
    setEditing(null);
    setTypingUsers([]);
  }, [conversationId]);

  // ==========================================
  // LOAD MESSAGES
  // ==========================================

  useEffect(() => {
    if (!conversationId) return undefined;

    let alive = true;

    setLoading(true);
    setMessages([]);
    setReply(null);
    setEditing(null);
    setTypingUsers([]);
    setNotice('');

    socket?.emit('conversation:join', { conversationId });

    async function loadMessages() {
      try {
        const { data } = await api.get(
          `/conversations/${conversationId}/messages`
        );

        if (!alive) return;

        const loadedMessages = Array.isArray(data?.messages)
          ? data.messages
          : [];

        setMessages(loadedMessages);
        scrollBottom('instant');
      } catch (error) {
        if (alive) {
          setNotice(
            error.response?.data?.message ||
            'Impossible de charger les messages.'
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    loadMessages();

    socket?.emit('conversation:read', { conversationId });

    return () => {
      alive = false;

      if (typingTimer.current) {
        clearTimeout(typingTimer.current);
      }

      socket?.emit('typing:stop', { conversationId });
    };
  }, [conversationId, socket, scrollBottom]);

  // ==========================================
  // REAL-TIME MESSAGE EVENTS
  // ==========================================

  useEffect(() => {
    if (!socket || !conversationId) return undefined;

    const add = message => {
      const messageConversationId =
        message?.conversation_id ??
        message?.conversationId;

      if (String(messageConversationId) !== String(conversationId)) {
        return;
      }

      setMessages(current => {
        const exists = current.some(
          item => String(item.id) === String(message.id)
        );

        if (exists) {
          return current.map(item =>
            String(item.id) === String(message.id)
              ? { ...item, ...message }
              : item
          );
        }

        return [...current, message];
      });

      const senderId = String(
        message.sender_id ??
        message.senderId ??
        ''
      );

      if (senderId && senderId !== String(user?.id)) {
        socket.emit('conversation:read', { conversationId });
      }

      scrollBottom();
    };

    const update = message => {
      const messageConversationId =
        message?.conversation_id ??
        message?.conversationId;

      if (String(messageConversationId) !== String(conversationId)) {
        return;
      }

      setMessages(current =>
        current.map(item =>
          String(item.id) === String(message.id)
            ? { ...item, ...message }
            : item
        )
      );
    };

    const typing = payload => {
      if (!payload) return;

      if (
        String(payload.conversationId) !== String(conversationId) ||
        String(payload.userId) === String(user?.id)
      ) {
        return;
      }

      setTypingUsers(current => {
        if (payload.typing) {
          return [...new Set([...current, payload.userId])];
        }

        return current.filter(
          id => String(id) !== String(payload.userId)
        );
      });
    };

    socket.on('message:new', add);
    socket.on('message:updated', update);
    socket.on('typing:update', typing);

    return () => {
      socket.off('message:new', add);
      socket.off('message:updated', update);
      socket.off('typing:update', typing);
    };
  }, [socket, conversationId, user?.id, scrollBottom]);

  // ==========================================
  // RECEIVE GROUP CONFERENCE INVITATION
  // ==========================================

  useEffect(() => {
    if (!socket || !isGroup) return undefined;

    const receiveInvite = payload => {
      if (String(payload?.conversationId) !== String(conversationId)) {
        return;
      }

      if (String(payload?.inviter?.id) === String(user?.id)) {
        return;
      }

      if (!payload?.conferenceId) return;

      setGroupCallInvite(payload);
    };

    socket.on('group-call:invite', receiveInvite);

    return () => {
      socket.off('group-call:invite', receiveInvite);
    };
  }, [socket, isGroup, conversationId, user?.id]);

  // ==========================================
  // OPEN GROUP PROFILE EDITOR
  // ==========================================

  const openGroupProfileEditor = () => {
    if (!canManageGroup) {
      setNotice(
        'Seuls les administrateurs peuvent modifier le profil du groupe.'
      );
      return;
    }

    setGroupTitleDraft(groupTitle || '');
    setGroupAvatarFile(null);
    setRemoveGroupAvatar(false);
    setGroupProfileError('');
    setGroupProfileSuccess('');
    setGroupEditOpen(true);
    setInfoOpen(false);
  };

  // ==========================================
  // SELECT GROUP AVATAR
  // ==========================================

  const selectGroupAvatar = event => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setGroupProfileError('Veuillez sélectionner une image valide.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setGroupProfileError(
        'La photo du groupe ne doit pas dépasser 5 Mo.'
      );
      return;
    }

    setGroupAvatarFile(file);
    setRemoveGroupAvatar(false);
    setGroupProfileError('');
    setGroupProfileSuccess('');
  };

  // ==========================================
  // REMOVE GROUP AVATAR
  // ==========================================

  const clearGroupAvatar = () => {
    setGroupAvatarFile(null);
    setRemoveGroupAvatar(true);
    setGroupProfileError('');
    setGroupProfileSuccess('');
  };

  // ==========================================
  // UPDATE GROUP PROFILE
  // ==========================================

  const saveGroupProfile = async event => {
    event?.preventDefault();

    if (!canManageGroup) {
      setGroupProfileError(
        'Vous ne pouvez pas modifier le profil de ce groupe.'
      );
      return;
    }

    const title = groupTitleDraft.trim();

    if (title.length < 2 || title.length > 100) {
      setGroupProfileError(
        'Le nom du groupe doit contenir entre 2 et 100 caractères.'
      );
      return;
    }

    setSavingGroupProfile(true);
    setGroupProfileError('');
    setGroupProfileSuccess('');

    try {
      let avatarUrl = groupAvatar;

      if (groupAvatarFile) {
        const form = new FormData();
        form.append('file', groupAvatarFile);

        const { data } = await api.post('/uploads', form);
        avatarUrl = getUploadedFileUrl(data);

        if (!avatarUrl) {
          throw new Error(
            'Le serveur n’a pas retourné une URL valide pour la photo.'
          );
        }
      } else if (removeGroupAvatar) {
        avatarUrl = null;
      }

      const { data } = await api.patch(
        `/conversations/${conversationId}/profile`,
        { title, avatarUrl }
      );

      if (!data?.success) {
        throw new Error(
          data?.message ||
          'Impossible de mettre à jour le profil du groupe.'
        );
      }

      const updatedConversation = data.conversation || {};

      setGroupTitle(updatedConversation.title || title);
      setGroupAvatar(
        updatedConversation.avatar_url !== undefined
          ? updatedConversation.avatar_url
          : avatarUrl
      );

      setGroupAvatarFile(null);
      setRemoveGroupAvatar(false);
      setGroupProfileSuccess(
        'Le profil du groupe a été mis à jour avec succès.'
      );

      setGroupEditOpen(false);
      setInfoOpen(true);
    } catch (error) {
      console.error('[GROUP PROFILE UPDATE]', error);
      setGroupProfileError(
        error.response?.data?.message ||
        error.message ||
        'Impossible de modifier le profil du groupe.'
      );
    } finally {
      setSavingGroupProfile(false);
    }
  };

  // ==========================================
  // START / ACCEPT / IGNORE GROUP CONFERENCE
  // ==========================================

  const startGroupConference = useCallback(() => {
    if (!socket) {
      setNotice('Connexion au serveur impossible.');
      return;
    }

    const newConferenceId = createConferenceId();
    setGroupCallInvite(null);
    setNotice('');

    setGroupConference({
      conferenceId: newConferenceId,
      isInitiator: true
    });
  }, [socket]);

  const acceptGroupConference = useCallback(() => {
    if (!groupCallInvite?.conferenceId) return;

    setGroupConference({
      conferenceId: groupCallInvite.conferenceId,
      isInitiator: false
    });

    setGroupCallInvite(null);
    setNotice('');
  }, [groupCallInvite]);

  const ignoreGroupConference = useCallback(() => {
    setGroupCallInvite(null);
  }, []);

  // ==========================================
  // SEARCH MESSAGES
  // ==========================================

  const filteredMessages = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return messagesWithProfiles;

    return messagesWithProfiles.filter(message =>
      (message.body || '').toLowerCase().includes(q) ||
      (message.attachment_name || '').toLowerCase().includes(q) ||
      (message.sender_name || '').toLowerCase().includes(q)
    );
  }, [messagesWithProfiles, searchTerm]);

  // ==========================================
  // SEND MESSAGE
  // ==========================================

  const send = async ({ text, file }) => {
    if (!socket) {
      throw new Error('Connexion au serveur impossible.');
    }

    let attachment = null;
    let messageType = 'text';

    if (file) {
      if (file.size > 15 * 1024 * 1024) {
        throw new Error('Le fichier dépasse la limite de 15 Mo.');
      }

      const form = new FormData();
      form.append('file', file);

      const { data } = await api.post('/uploads', form);

      if (!data?.file) {
        throw new Error(
          'Le serveur n’a pas retourné le fichier envoyé.'
        );
      }

      attachment = data.file;
      messageType = data.file.type || 'file';
    }

    await new Promise((resolve, reject) => {
      socket.emit(
        'message:send',
        {
          conversationId,
          body: text,
          messageType,
          attachment,
          replyToId: reply?.id || null
        },
        result => {
          if (!result?.ok || !result.message) {
            reject(new Error(result?.message || 'Envoi impossible.'));
            return;
          }

          setMessages(current => {
            const exists = current.some(
              item => String(item.id) === String(result.message.id)
            );
            if (exists) return current;
            return [...current, result.message];
          });

          resolve();
        }
      );
    });

    setReply(null);
    setNotice('');
    scrollBottom();
  };

  // ==========================================
  // TYPING
  // ==========================================

  const onTyping = () => {
    if (!socket) return;

    socket.emit('typing:start', { conversationId });

    if (typingTimer.current) {
      clearTimeout(typingTimer.current);
    }

    typingTimer.current = setTimeout(() => {
      socket.emit('typing:stop', { conversationId });
    }, 1300);
  };

  // ==========================================
  // EDIT / DELETE / REACT
  // ==========================================

  const editMessage = message => {
    setEditing(message);
    setReply(null);
  };

  const saveEdit = async body => {
    if (!socket) {
      throw new Error('Connexion au serveur impossible.');
    }
    if (!editing?.id) {
      throw new Error('Message à modifier introuvable.');
    }

    return new Promise((resolve, reject) => {
      socket.emit(
        'message:edit',
        { messageId: editing.id, body },
        result => {
          if (!result?.ok || !result.message) {
            reject(
              new Error(
                result?.message || 'Modification impossible.'
              )
            );
            return;
          }

          setMessages(current =>
            current.map(item =>
              String(item.id) === String(editing.id)
                ? { ...item, ...result.message }
                : item
            )
          );

          setEditing(null);
          resolve();
        }
      );
    });
  };

  const deleteMessage = message => {
    if (!socket) return;

    if (
      !window.confirm(
        'Supprimer ce message pour tous les participants ?'
      )
    ) {
      return;
    }

    socket.emit(
      'message:delete',
      { messageId: message.id, forEveryone: true },
      result => {
        if (!result?.ok || !result.message) {
          setNotice(
            result?.message || 'Suppression impossible.'
          );
          return;
        }

        setMessages(current =>
          current.map(item =>
            String(item.id) === String(message.id)
              ? { ...item, ...result.message }
              : item
          )
        );
      }
    );
  };

  const react = (messageId, emoji) => {
    if (!socket) return;

    socket.emit('message:react', { messageId, emoji }, result => {
      if (!result?.ok || !result.message) {
        setNotice(result?.message || 'Réaction impossible.');
        return;
      }

      setMessages(current =>
        current.map(item =>
          String(item.id) === String(messageId)
            ? { ...item, ...result.message }
            : item
        )
      );
    });
  };

  // ==========================================
  // PROFILE IMAGE FOR PREVIEW
  // ==========================================

  const displayedGroupAvatar = groupAvatarFile
    ? groupAvatarPreview
    : removeGroupAvatar
      ? ''
      : groupAvatar
        ? assetUrl(groupAvatar)
        : '';

  const currentUserId = user?.id;

  // ==========================================
  // RENDER
  // ==========================================

  let previousDay = '';

  const groupMemberNames = useMemo(() => {
    if (!isGroup) return '';
    const list = Array.isArray(conversation?.members)
      ? conversation.members
      : [];
    return list
      .map(m => m.display_name || m.user?.display_name || m.username)
      .filter(Boolean)
      .join(', ');
  }, [isGroup, conversation?.members]);

  return (
    <section
      className="novachat-chat-window relative flex h-full min-h-0 w-full min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-[#0b141a] text-slate-100"
      style={{ touchAction: 'pan-y' }}
    >

      {/* ==================================== */}
      {/* HEADER WHATSAPP DARK */}
      {/* ==================================== */}

      <header className="relative z-30 flex h-14 min-h-14 w-full min-w-0 shrink-0 items-center justify-between gap-1 border-b border-white/5 bg-[#202c33] px-2 sm:h-16 sm:min-h-16 sm:px-4">

        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-3">

          <button
            onClick={onBack}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 active:scale-95 md:hidden sm:h-10 sm:w-10"
            type="button"
            aria-label="Retour"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            className="relative shrink-0"
          >
            <Avatar
              user={
                isGroup
                  ? {
                      display_name: activeConversation.displayName,
                      avatar_url: activeConversation.avatar_url
                    }
                  : other
              }
              size="sm"
              online={isOnline}
            />

            {isOnline && !isGroup && (
              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#202c33] bg-emerald-400" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[13px] font-bold leading-5 text-white sm:text-[15px]">
              {activeConversation.displayName}
            </h2>

            <p className="mt-0 truncate text-[10px] leading-4 text-slate-400 sm:mt-0.5 sm:text-[12px]">
              {typingUsers.length ? (
                <span className="font-medium text-emerald-400">
                  En train d’écrire…
                </span>
              ) : isGroup ? (
                groupMemberNames || `${conversation.members?.length || 0} membres`
              ) : isOnline ? (
                'En ligne'
              ) : other?.last_seen ? (
                `Vu(e) ${new Date(other.last_seen).toLocaleString([], {
                  dateStyle: 'short',
                  timeStyle: 'short'
                })}`
              ) : (
                'Conversation privée'
              )}
            </p>
          </div>
        </div>

        {/* ACTIONS STYLE WHATSAPP */}
        <div className="relative flex shrink-0 items-center gap-0 sm:gap-1">

          {isGroup ? (
            <button
              onClick={startGroupConference}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-2.5 py-2 text-emerald-400 transition hover:bg-emerald-500/25 active:scale-95"
              title="Démarrer une visioconférence de groupe"
              type="button"
            >
              <Users size={18} />
              <ChevronDown size={14} className="hidden sm:block" />
            </button>
          ) : (
            <>
              <button
                onClick={() => onStartCall?.('audio', conversation)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 active:scale-95 sm:h-10 sm:w-10"
                title="Appel audio"
                type="button"
              >
                <Phone size={19} />
              </button>

              <button
                onClick={() => onStartCall?.('video', conversation)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-300 transition hover:bg-white/10 active:scale-95 sm:h-10 sm:w-10"
                title="Appel vidéo"
                type="button"
              >
                <Video size={20} />
              </button>
            </>
          )}

          <button
            className={`hidden h-9 w-9 items-center justify-center rounded-full transition active:scale-95 sm:flex sm:h-10 sm:w-10 ${
              searchOpen
                ? 'bg-white/10 text-emerald-400'
                : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Rechercher dans la discussion"
            onClick={() => setSearchOpen(value => !value)}
            type="button"
          >
            <Search size={19} />
          </button>

          <button
            onClick={() => setInfoOpen(value => !value)}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95 sm:h-10 sm:w-10 ${
              infoOpen
                ? 'bg-white/10 text-emerald-400'
                : 'text-slate-300 hover:bg-white/10'
            }`}
            title="Informations"
            aria-label="Informations de la conversation"
            type="button"
          >
            <MoreVertical size={20} />
          </button>
        </div>
      </header>

      {/* ==================================== */}
      {/* SEARCH BAR */}
      {/* ==================================== */}

      {searchOpen && (
        <div className="relative z-10 flex min-w-0 items-center gap-2 border-b border-white/5 bg-[#111b21] px-3 py-2.5 animate-fade-in sm:px-4">

          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-emerald-400">
            <Search size={15} />
          </span>

          <input
            autoFocus
            value={searchTerm}
            onChange={event => setSearchTerm(event.target.value)}
            className="min-w-0 flex-1 bg-transparent py-1 text-sm font-medium text-white outline-none placeholder:text-slate-500"
            placeholder="Rechercher un mot, un fichier ou un membre…"
          />

          {searchTerm && (
            <span className="hidden shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400 sm:inline-flex">
              {filteredMessages.length} résultat{filteredMessages.length > 1 ? 's' : ''}
            </span>
          )}

          <button
            onClick={() => {
              setSearchTerm('');
              setSearchOpen(false);
            }}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white active:scale-95"
            type="button"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* ==================================== */}
      {/* GENERAL NOTICE */}
      {/* ==================================== */}

      {notice && (
        <div className="relative z-10 mx-2 mt-2 flex min-w-0 items-start justify-between gap-2 rounded-xl bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/30 animate-fade-in sm:mx-4 sm:mt-3 sm:px-4">

          <span className="flex min-w-0 flex-1 items-start gap-2 break-words [overflow-wrap:anywhere]">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500/20 text-rose-400">
              <X size={11} />
            </span>
            {notice}
          </span>

          <button
            onClick={() => setNotice('')}
            className="flex h-6 w-6 items-center justify-center rounded-lg text-rose-300 transition hover:bg-rose-500/20 active:scale-95"
            type="button"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ==================================== */}
      {/* GROUP CALL INVITATION */}
      {/* ==================================== */}

      {isGroup && groupCallInvite && !groupConference && (
        <div className="relative z-10 mx-2 mt-2 overflow-hidden rounded-2xl bg-[#202c33] p-3 shadow-lg ring-1 ring-emerald-500/30 animate-fade-in sm:mx-5 sm:mt-3 sm:p-4">

          <div className="relative flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

            <div className="flex min-w-0 items-center gap-3">
              <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                <Video size={20} />
              </div>

              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-bold text-white">
                  Invitation visio
                  <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[8px] font-black uppercase text-white">
                    Live
                  </span>
                </p>

                <p className="mt-0.5 truncate text-xs text-slate-400">
                  <span className="font-bold text-slate-200">
                    {groupCallInvite.inviter?.display_name ||
                     groupCallInvite.inviter?.username ||
                     'Un membre'}
                  </span>{' '}
                  vous invite à rejoindre le groupe.
                </p>
              </div>
            </div>

            <div className="flex w-full shrink-0 gap-2 sm:w-auto">
              <button
                onClick={ignoreGroupConference}
                className="min-h-10 flex-1 rounded-full bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/10 active:scale-95 sm:flex-none"
                type="button"
              >
                Ignorer
              </button>

              <button
                onClick={acceptGroupConference}
                className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-400 active:scale-95 sm:flex-none"
                type="button"
              >
                <PhoneCall size={14} />
                Rejoindre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================== */}
      {/* GROUP INFORMATION DRAWER / POPOVER */}
      {/* ==================================== */}

      {infoOpen && (
        <>
          <div
            className="fixed inset-0 z-10 bg-black/35 sm:bg-transparent"
            onClick={() => setInfoOpen(false)}
          />

          <div className="fixed inset-x-0 bottom-0 z-20 max-h-[78dvh] w-full overflow-hidden rounded-t-3xl bg-[#111b21] shadow-2xl ring-1 ring-white/10 animate-scale-in sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-3 sm:top-[64px] sm:max-h-[min(75vh,620px)] sm:w-[min(340px,calc(100vw-24px))] sm:rounded-2xl sm:origin-top-right">

            <div className="bg-[#202c33] p-4 pb-3 sm:p-4">

              <div className="flex items-center gap-3">
                <Avatar
                  user={
                    isGroup
                      ? {
                          id: conversation.id,
                          display_name: activeConversation.displayName,
                          avatar_url: activeConversation.avatar_url
                        }
                      : other
                  }
                  size="lg"
                  online={isOnline}
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">
                    {activeConversation.displayName}
                  </p>

                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {isGroup
                      ? `${conversation.members?.length || 0} membres`
                      : `@${other?.username || ''}`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  setSearchOpen(true);
                }}
                className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-full bg-white/5 px-3 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 active:scale-[0.98] sm:hidden"
              >
                <Search size={15} />
                Rechercher dans la conversation
              </button>

              {canManageGroup && (
                <button
                  type="button"
                  onClick={openGroupProfileEditor}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500/15 px-3 py-2.5 text-xs font-bold text-emerald-400 transition hover:bg-emerald-500/25 active:scale-[0.98]"
                >
                  <Camera size={15} />
                  Modifier le profil du groupe
                </button>
              )}
            </div>

            <div className="max-h-[45dvh] overflow-y-auto overscroll-contain p-4 sm:max-h-72">
              {isGroup ? (
                <>
                  <p className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Membres du groupe
                  </p>

                  <div className="space-y-1">
                    {conversation.members?.map(member => (
                      <div
                        key={member.membership_id || member.id || member.user_id}
                        className="flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-white/5"
                      >
                        <Avatar user={member.user || member} size="sm" />

                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-200">
                          {member.display_name ||
                           member.user?.display_name ||
                           member.username ||
                           'Utilisateur'}
                        </span>

                        {(member.member_role === 'owner' ||
                          member.member_role === 'admin') && (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold text-amber-400">
                            <Crown size={9} />
                            {member.member_role === 'owner' ? 'Owner' : 'Admin'}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="rounded-xl bg-[#202c33] p-3 text-xs leading-5 text-slate-300">
                  {other?.about || 'Aucune description.'}
                </p>
              )}
            </div>

            <div className="border-t border-white/5 p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:pb-3">
              <button
                onClick={() => setInfoOpen(false)}
                className="w-full rounded-full bg-white/5 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/10 active:scale-[0.98]"
                type="button"
              >
                Fermer
              </button>
            </div>
          </div>
        </>
      )}

      {/* ==================================== */}
      {/* GROUP PROFILE EDIT MODAL (DARK) */}
      {/* ==================================== */}

      {groupEditOpen && canManageGroup && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 p-2 pb-[max(8px,env(safe-area-inset-bottom))] backdrop-blur-sm sm:p-5"
          onMouseDown={event => {
            if (event.target === event.currentTarget && !savingGroupProfile) {
              setGroupEditOpen(false);
            }
          }}
        >
          <div className="my-auto max-h-[calc(100dvh-16px)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#202c33] text-slate-100 shadow-2xl sm:max-h-[calc(100dvh-40px)]">

            <div className="flex items-center justify-between border-b border-white/5 px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-white">
                  Modifier le groupe
                </h3>
                <p className="mt-0.5 text-xs text-slate-400">
                  Photo et nom du groupe
                </p>
              </div>

              <button
                type="button"
                disabled={savingGroupProfile}
                onClick={() => setGroupEditOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400 disabled:opacity-50"
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveGroupProfile} className="space-y-4 p-4 sm:space-y-5 sm:p-5">

              <div className="flex flex-col items-center">
                <div className="relative">
                  <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-[#111b21] bg-emerald-500/15 shadow-xl">
                    {displayedGroupAvatar ? (
                      <img
                        src={displayedGroupAvatar}
                        alt="Photo du groupe"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Users size={40} className="text-emerald-400" />
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={savingGroupProfile}
                    onClick={() => groupAvatarInputRef.current?.click()}
                    className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#202c33] bg-emerald-500 text-white shadow-lg transition hover:scale-105 active:scale-95 disabled:opacity-50"
                    title="Choisir une photo"
                  >
                    <Camera size={16} />
                  </button>
                </div>

                <input
                  ref={groupAvatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={selectGroupAvatar}
                />

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={savingGroupProfile}
                    onClick={() => groupAvatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
                  >
                    <ImagePlus size={14} />
                    Choisir une photo
                  </button>

                  {(groupAvatar || groupAvatarFile) && !removeGroupAvatar && (
                    <button
                      type="button"
                      disabled={savingGroupProfile}
                      onClick={clearGroupAvatar}
                      className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1.5 text-[11px] font-bold text-rose-400 transition hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                      Supprimer
                    </button>
                  )}
                </div>

                {groupAvatarFile && (
                  <p className="mt-2 max-w-full truncate text-[10px] font-semibold text-emerald-400">
                    {groupAvatarFile.name}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="group-profile-title"
                  className="mb-2 block text-xs font-bold text-slate-300"
                >
                  Nom du groupe
                </label>

                <input
                  id="group-profile-title"
                  type="text"
                  minLength={2}
                  maxLength={100}
                  required
                  value={groupTitleDraft}
                  onChange={event => {
                    setGroupTitleDraft(event.target.value);
                    setGroupProfileError('');
                  }}
                  placeholder="Nom du groupe"
                  disabled={savingGroupProfile}
                  className="w-full rounded-xl border border-white/10 bg-[#111b21] px-4 py-3 text-sm font-medium text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500 disabled:opacity-60"
                />

                <p className="mt-1 text-right text-[10px] text-slate-500">
                  {groupTitleDraft.length}/100
                </p>
              </div>

              {groupProfileError && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/15 p-3 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/30">
                  <X size={15} className="mt-0.5 shrink-0" />
                  <span>{groupProfileError}</span>
                </div>
              )}

              {groupProfileSuccess && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 p-3 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                  <CheckCircle2 size={15} />
                  {groupProfileSuccess}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-white/5 pt-4 sm:flex-row">
                <button
                  type="button"
                  disabled={savingGroupProfile}
                  onClick={() => setGroupEditOpen(false)}
                  className="min-h-11 w-full flex-1 rounded-full bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/10 disabled:opacity-50 sm:w-auto"
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={savingGroupProfile || groupTitleDraft.trim().length < 2}
                  className="flex min-h-11 w-full flex-1 items-center justify-center gap-2 rounded-full bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {savingGroupProfile ? (
                    <>
                      <LoaderCircle size={15} className="animate-spin" />
                      Enregistrement...
                    </>
                  ) : (
                    <>
                      <Save size={15} />
                      Enregistrer
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================== */}
      {/* MESSAGES WALLPAPER DARK */}
      {/* ==================================== */}

      <div
        ref={listRef}
        className="chat-wallpaper relative min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-2 py-3 sm:px-8 sm:py-6"
        style={{
          backgroundColor: '#0b141a',
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px)',
          backgroundSize: '22px 22px'
        }}
      >
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <LoaderCircle className="animate-spin text-emerald-400" size={28} />
              <p className="text-xs font-semibold text-slate-400">
                Chargement des messages…
              </p>
            </div>
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="flex h-full min-h-64 flex-col items-center justify-center text-center animate-fade-in">
            <span className="flex h-20 w-20 items-center justify-center rounded-3xl bg-[#202c33] text-emerald-400 shadow-xl">
              <MessageCircle size={32} />
            </span>

            <h3 className="mt-5 font-display text-lg font-bold text-slate-200">
              {searchTerm
                ? 'Aucun message trouvé'
                : 'La conversation commence ici'}
            </h3>

            <p className="mt-1 max-w-xs text-xs leading-5 text-slate-400">
              {searchTerm
                ? 'Essayez une autre recherche.'
                : 'Envoyez un premier message et faites connaissance.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-1.5">

            {filteredMessages.map(message => {
              const day = dayLabel(message.created_at);
              const showDay = day !== previousDay;
              previousDay = day;

              const senderId = String(
                message.sender_id ??
                message.senderId ??
                message.user_id ??
                ''
              );

              const isOwn = senderId === String(currentUserId);

              return (
                <div key={message.id} className="contents min-w-0">

                  {showDay && (
                    <div className="my-3 flex justify-center">
                      <span className="max-w-[90%] rounded-lg bg-[#182229] px-3 py-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 shadow">
                        {day}
                      </span>
                    </div>
                  )}

                  <MessageBubble
                    message={message}
                    isOwn={isOwn}
                    currentUserId={currentUserId}
                    onReply={() => {
                      setReply(message);
                      setEditing(null);
                    }}
                    onEdit={() => editMessage(message)}
                    onDelete={() => deleteMessage(message)}
                    onReact={react}
                  />
                </div>
              );
            })}

            {typingUsers.length > 0 && (
              <div className="flex items-center gap-2 self-start rounded-xl rounded-bl-none bg-[#202c33] px-3.5 py-2.5 text-xs font-semibold text-slate-300 shadow">

                <span className="flex gap-1">
                  <i className="pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <i className="pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-400 [animation-delay:150ms]" />
                  <i className="pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-400 [animation-delay:300ms]" />
                </span>

                Écriture en cours
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================================== */}
      {/* MESSAGE COMPOSER */}
      {/* ==================================== */}

      <div className="relative z-20 w-full min-w-0 shrink-0">
      <Composer
        onSend={send}
        onTyping={onTyping}
        reply={reply}
        onCancelReply={() => setReply(null)}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        onSaveEdit={saveEdit}
      />
      </div>

      {/* ==================================== */}
      {/* GROUP CONFERENCE */}
      {/* ==================================== */}

      {groupConference && (
        <GroupConference
          conversation={activeConversation}
          socket={socket}
          conferenceId={groupConference.conferenceId}
          isInitiator={groupConference.isInitiator}
          onClose={() => setGroupConference(null)}
        />
      )}
    </section>
  );
}