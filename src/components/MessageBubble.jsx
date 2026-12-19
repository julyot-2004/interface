import { useEffect, useState } from 'react';

import {
  Check,
  CheckCheck,
  Pencil,
  Reply,
  Smile,
  Trash2,
  FileText,
  Download,
  Music,
  Film,
  X
} from 'lucide-react';

import { assetUrl } from '../lib/api';

function clock(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getSenderName(message) {
  return (
    message.sender_name ||
    message.senderName ||
    message.display_name ||
    message.displayName ||
    message.sender?.display_name ||
    message.sender?.displayName ||
    message.user?.display_name ||
    message.user?.displayName ||
    message.username ||
    message.sender?.username ||
    'Utilisateur'
  );
}

function getSenderAvatar(message) {
  return (
    message.sender_avatar_url ||
    message.senderAvatarUrl ||
    message.sender_avatar ||
    message.senderAvatar ||
    message.avatar_url ||
    message.avatarUrl ||
    message.profile_photo ||
    message.profile_picture ||
    message.sender?.avatar_url ||
    message.sender?.avatarUrl ||
    message.sender?.profile_photo ||
    message.user?.avatar_url ||
    message.user?.avatarUrl ||
    null
  );
}

// ==========================================
// AVATAR WITH FULLSCREEN PREVIEW
// ==========================================

function MessageAvatar({ name, avatarUrl, isOwn }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const initial =
    String(name || 'U').trim().charAt(0).toUpperCase() || 'U';

  useEffect(() => {
    setImageFailed(false);
    setPreviewOpen(false);
  }, [avatarUrl]);

  useEffect(() => {
    if (!previewOpen) return undefined;

    const handleKeyDown = event => {
      if (event.key === 'Escape') setPreviewOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [previewOpen]);

  const hasImage = Boolean(avatarUrl) && !imageFailed;

  return (
    <>
      <button
        type="button"
        disabled={!hasImage}
        onClick={() => hasImage && setPreviewOpen(true)}
        title={hasImage ? `Voir la photo de ${name}` : name}
        aria-label={hasImage ? `Voir la photo de ${name}` : name}
        className={`group/avatar relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-8 sm:w-8 ${
          isOwn
            ? 'bg-emerald-600 text-white'
            : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white'
        } ${
          hasImage
            ? 'cursor-zoom-in transition-transform hover:scale-105 active:scale-95'
            : 'cursor-default'
        }`}
      >
        <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white">
          {initial}
        </span>

        {hasImage && (
          <img
            src={avatarUrl}
            alt={name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => {
              setImageFailed(true);
              setPreviewOpen(false);
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </button>

      {previewOpen && hasImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Photo de profil de ${name}`}
          onMouseDown={event => {
            if (event.target === event.currentTarget) setPreviewOpen(false);
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] backdrop-blur-md animate-in fade-in duration-200 sm:p-4"
        >
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-rose-500 sm:right-5 sm:top-5"
            aria-label="Fermer la photo"
          >
            <X size={22} />
          </button>

          <div className="flex max-h-full max-w-full flex-col items-center gap-3 sm:gap-4">
            <div className="flex max-h-[calc(100dvh-8rem)] max-w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl sm:max-h-[78vh] sm:max-w-[90vw]">
              <img
                src={avatarUrl}
                alt={`Photo de profil de ${name}`}
                className="max-h-[calc(100dvh-8rem)] max-w-full object-contain sm:max-h-[78vh] sm:max-w-[90vw]"
                onError={() => {
                  setImageFailed(true);
                  setPreviewOpen(false);
                }}
              />
            </div>

            <div className="flex max-w-full items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-bold text-white backdrop-blur-xl sm:px-5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                {initial}
              </span>
              <span className="max-w-[65vw] truncate">{name}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ==========================================
// MESSAGE BUBBLE WHATSAPP DARK
// ==========================================

export default function MessageBubble({
  message,
  isOwn,
  onReply,
  onEdit,
  onDelete,
  onReact,
  currentUserId
}) {
  const senderName = getSenderName(message);
  const avatarSource = getSenderAvatar(message);
  const avatarUrl = avatarSource ? assetUrl(avatarSource) : '';

  const fileUrl = message.attachment_url
    ? assetUrl(message.attachment_url)
    : '';

  const deleted = Boolean(message.is_deleted || message.deleted_at);

  const readCount = Number(message.read_count) || 0;
  const deliveredCount = Number(message.delivered_count) || 0;

  const reactions = Array.isArray(message.reactions)
    ? message.reactions
    : [];

  const fileSizeMb = message.attachment_size
    ? `${(message.attachment_size / 1024 / 1024).toFixed(2)} Mo`
    : 'Pièce jointe';

  return (
    <div
      className={`group message-enter flex w-full min-w-0 max-w-full items-end gap-1.5 ${
        isOwn ? 'justify-end' : 'justify-start'
      }`}
    >
      {/* AVATAR LEFT FOR RECEIVED */}
      {!isOwn && (
        <MessageAvatar
          name={senderName}
          avatarUrl={avatarUrl}
          isOwn={isOwn}
        />
      )}

      {/* BUBBLE */}
      <div
        className={`relative w-fit min-w-0 max-w-[min(82%,560px)] rounded-xl px-2.5 py-1.5 shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-all sm:max-w-[70%] ${
          isOwn
            ? 'rounded-tr-none bg-[#005c4b] text-slate-100'
            : 'rounded-tl-none bg-[#202c33] text-slate-100'
        }`}
      >
        {/* SENDER NAME (GROUP / RECEIVED) */}
        {!isOwn && (
          <p className="mb-0.5 max-w-full truncate text-[11.5px] font-bold text-teal-300">
            {senderName}
          </p>
        )}

        {/* REPLY */}
        {message.reply_to_id && (
          <div className="mb-1.5 flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border-l-[3px] border-emerald-400 bg-black/25 px-2.5 py-1.5 text-[11px] text-slate-300">
            <Reply size={11} className="shrink-0 text-emerald-400" />
            <span className="truncate font-medium">Réponse à un message</span>
          </div>
        )}

        {/* DELETED */}
        {deleted ? (
          <p className="flex min-w-0 items-center gap-1.5 py-0.5 text-[13px] italic text-slate-400">
            <Trash2 size={12} className="shrink-0 opacity-70" />
            <span className="break-words">Ce message a été supprimé.</span>
          </p>
        ) : (
          <>
            {/* IMAGE */}
            {message.message_type === 'image' && fileUrl && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noreferrer"
                aria-label={`Ouvrir ${message.attachment_name || 'l’image'}`}
                className="group/img relative mb-1.5 block w-fit max-w-full overflow-hidden rounded-lg"
              >
                <img
                  src={fileUrl}
                  alt={message.attachment_name || 'Image'}
                  className="block max-h-[min(65vh,18rem)] max-w-full rounded-lg object-contain transition-transform duration-300 group-hover/img:scale-[1.02]"
                  loading="lazy"
                />
              </a>
            )}

            {/* VIDEO */}
            {message.message_type === 'video' && fileUrl && (
              <div className="relative mb-1.5 max-w-full overflow-hidden rounded-lg bg-black">
                <video
                  src={fileUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className="block max-h-[min(55vh,20rem)] w-full max-w-full rounded-lg object-contain"
                />
                <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                  <Film size={9} /> Vidéo
                </span>
              </div>
            )}

            {/* AUDIO */}
            {message.message_type === 'audio' && fileUrl && (
              <div className="mb-1.5 flex min-w-0 max-w-full items-center gap-2 rounded-lg bg-black/20 p-2">
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                  <Music size={15} />
                </span>
                <audio
                  src={fileUrl}
                  controls
                  preload="metadata"
                  className="h-10 min-w-0 max-w-full flex-1"
                />
              </div>
            )}

            {/* FILE */}
            {message.message_type === 'file' && fileUrl && (
              <a
                href={fileUrl}
                download={message.attachment_name || true}
                target="_blank"
                rel="noreferrer"
                className="group/file mb-1.5 flex w-full min-w-0 max-w-full items-center gap-2 rounded-lg bg-black/25 p-2 transition hover:bg-black/35 sm:min-w-[12rem] sm:p-2.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 sm:h-10 sm:w-10">
                  <FileText size={18} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block max-w-full truncate text-xs font-bold text-slate-100">
                    {message.attachment_name || 'Fichier joint'}
                  </span>
                  <span className="mt-0.5 block text-[10px] text-slate-400">
                    {fileSizeMb}
                  </span>
                </span>

                <Download size={15} className="shrink-0 text-slate-400" />
              </a>
            )}

            {/* BODY + INLINE TIME */}
            {message.body && (
              <p className="min-w-0 max-w-full whitespace-pre-wrap break-words text-[14px] leading-[1.42] text-slate-100 [overflow-wrap:anywhere]">
                {message.body}
                <span className="float-right ml-2 mt-2 inline-flex translate-y-0.5 items-center gap-1 text-[10px] font-medium text-slate-400">
                  {message.edited_at && !deleted && (
                    <span className="text-[9px] italic">modifié</span>
                  )}
                  {clock(message.created_at)}
                  {isOwn &&
                    (readCount > 0 ? (
                      <CheckCheck size={14} className="text-sky-400" />
                    ) : deliveredCount > 0 ? (
                      <CheckCheck size={14} className="text-slate-400" />
                    ) : (
                      <Check size={14} className="text-slate-400" />
                    ))}
                </span>
              </p>
            )}
          </>
        )}

        {/* META IF NO BODY (MEDIA ONLY) */}
        {!message.body && (
          <div className="mt-1 flex min-w-0 items-center justify-end gap-1 text-[10px] font-medium text-slate-400">
            {message.edited_at && !deleted && (
              <span className="text-[9px] italic">modifié</span>
            )}
            {clock(message.created_at)}
            {isOwn &&
              (readCount > 0 ? (
                <CheckCheck size={14} className="text-sky-400" />
              ) : deliveredCount > 0 ? (
                <CheckCheck size={14} className="text-slate-400" />
              ) : (
                <Check size={14} className="text-slate-400" />
              ))}
          </div>
        )}

        {/* REACTIONS */}
        {reactions.length > 0 && (
          <div
            className={`mt-1 flex max-w-full flex-wrap gap-1 ${
              isOwn ? 'justify-end' : ''
            }`}
          >
            {reactions.map((reaction, index) => (
              <button
                key={`${reaction.user_id}-${reaction.emoji}-${index}`}
                type="button"
                onClick={() => onReact?.(message.id, reaction.emoji)}
                title={reaction.display_name || 'Réaction'}
                aria-label={`Réaction ${reaction.emoji}`}
                className={`rounded-full border px-1.5 py-0.5 text-xs transition-all hover:scale-110 active:scale-95 ${
                  String(reaction.user_id) === String(currentUserId)
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-white'
                    : 'border-white/10 bg-[#111b21] text-white'
                }`}
              >
                {reaction.emoji}
              </button>
            ))}
          </div>
        )}

        {/* MOBILE ACTIONS */}
        <div className="mt-1 flex flex-wrap items-center justify-end gap-1 border-t border-white/5 pt-1 md:hidden">
          <button
            title="Répondre"
            aria-label="Répondre"
            type="button"
            onClick={onReply}
            className="flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-slate-300 transition hover:bg-white/5 hover:text-white active:bg-white/10"
          >
            <Reply size={14} />
          </button>

          <button
            title="Réagir"
            aria-label="Réagir avec un pouce levé"
            type="button"
            onClick={() => onReact?.(message.id, '👍')}
            className="flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-slate-300 transition hover:bg-white/5 hover:text-white active:bg-white/10"
          >
            <Smile size={14} />
          </button>

          {isOwn && !deleted && message.message_type === 'text' && (
            <>
              <button
                title="Modifier"
                aria-label="Modifier le message"
                type="button"
                onClick={onEdit}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/5 hover:text-white active:bg-white/10"
              >
                <Pencil size={13} />
              </button>

              <button
                title="Supprimer"
                aria-label="Supprimer le message"
                type="button"
                onClick={onDelete}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-300 transition hover:bg-rose-500/20 active:bg-rose-500/30"
              >
                <Trash2 size={13} />
              </button>
            </>
          )}
        </div>

        {/* DESKTOP HOVER ACTIONS */}
        <div
          className={`absolute top-1/2 z-10 hidden -translate-y-1/2 items-center gap-0.5 rounded-xl border border-white/10 bg-[#111b21] p-1 shadow-xl md:group-hover:flex md:group-focus-within:flex ${
            isOwn ? '-left-24' : '-right-24'
          }`}
        >
          <button
            title="Réagir"
            aria-label="Réagir avec un pouce levé"
            type="button"
            onClick={() => onReact?.(message.id, '👍')}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Smile size={14} />
          </button>

          <button
            title="Répondre"
            aria-label="Répondre"
            type="button"
            onClick={onReply}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <Reply size={14} />
          </button>

          {isOwn && !deleted && message.message_type === 'text' && (
            <>
              <button
                title="Modifier"
                aria-label="Modifier le message"
                type="button"
                onClick={onEdit}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                <Pencil size={13} />
              </button>

              <button
                title="Supprimer"
                aria-label="Supprimer le message"
                type="button"
                onClick={onDelete}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-400 transition hover:bg-rose-500/20"
              >
                <Trash2 size={13} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* AVATAR RIGHT FOR OWN */}
      {isOwn && (
        <MessageAvatar
          name={senderName}
          avatarUrl={avatarUrl}
          isOwn={isOwn}
        />
      )}
    </div>
  );
}
