import { useCallback, useEffect, useRef, useState } from 'react';

import EmojiPicker from 'emoji-picker-react';

import {
  Paperclip,
  Send,
  Smile,
  X,
  Image as ImageIcon,
  FileText,
  Mic,
  LoaderCircle,
  Pencil,
  Reply,
  Trash2
} from 'lucide-react';

export default function Composer({
  onSend,
  onTyping,
  reply,
  onCancelReply,
  editing,
  onCancelEdit,
  onSaveEdit,
  disabled = false
}) {
  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const emojiWrapperRef = useRef(null);
  const attachWrapperRef = useRef(null);

  useEffect(() => {
    const handlePointerDown = event => {
      if (
        emojiWrapperRef.current &&
        !emojiWrapperRef.current.contains(event.target)
      ) {
        setEmojiOpen(false);
      }

      if (
        attachWrapperRef.current &&
        !attachWrapperRef.current.contains(event.target)
      ) {
        setAttachOpen(false);
      }
    };

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setEmojiOpen(false);
        setAttachOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (editing) {
      setText(editing.body || '');
      setFile(null);
      setFormError('');

      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        resizeTextarea();
      });
    } else {
      setText('');
    }
  }, [editing?.id]);

  const resizeTextarea = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 128)}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [text, resizeTextarea]);

  const chooseFile = accept => {
    if (!fileRef.current || disabled || busy || editing) return;

    fileRef.current.accept = accept;
    fileRef.current.click();
    setAttachOpen(false);
  };

  const onFile = event => {
    const next = event.target.files?.[0];

    if (next) {
      if (next.size > 15 * 1024 * 1024) {
        setFormError('Le fichier dépasse la limite de 15 Mo.');
        event.target.value = '';
        return;
      }

      setFile(next);
      setFormError('');
      setEmojiOpen(false);
    }

    event.target.value = '';
  };

  const removeFile = () => {
    setFile(null);
    if (fileRef.current) fileRef.current.value = '';
  };

  const insertEmoji = useCallback(
    emojiData => {
      const emoji = emojiData?.emoji;
      if (!emoji) return;

      const textarea = textareaRef.current;

      if (!textarea) {
        setText(current => current + emoji);
        return;
      }

      const start = textarea.selectionStart ?? text.length;
      const end = textarea.selectionEnd ?? text.length;
      const nextText = text.slice(0, start) + emoji + text.slice(end);

      setText(nextText);
      setFormError('');
      onTyping?.();

      requestAnimationFrame(() => {
        if (!textareaRef.current) return;
        const cursorPosition = start + emoji.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(cursorPosition, cursorPosition);
      });
    },
    [text, onTyping]
  );

  const submit = async event => {
    event?.preventDefault();
    if (busy || disabled) return;

    if (editing) {
      const body = text.trim();
      if (!body) return;

      setBusy(true);
      setFormError('');

      try {
        await onSaveEdit(body);
        setText('');
        setEmojiOpen(false);
      } catch (error) {
        setFormError(error?.message || 'Modification impossible.');
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!text.trim() && !file) return;

    setBusy(true);
    setFormError('');

    try {
      await onSend({ text: text.trim(), file });
      setText('');
      setFile(null);

      if (fileRef.current) fileRef.current.value = '';

      onCancelReply?.();
      setEmojiOpen(false);
      setAttachOpen(false);
    } catch (error) {
      setFormError(error?.message || 'Envoi impossible.');
    } finally {
      setBusy(false);

      requestAnimationFrame(() => {
        textareaRef.current?.focus();
        resizeTextarea();
      });
    }
  };

  const handleKeyDown = event => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }

    if (event.key === 'Escape' && (emojiOpen || attachOpen)) {
      event.preventDefault();
      setEmojiOpen(false);
      setAttachOpen(false);
    }
  };

  const cancelContext = () => {
    if (editing) onCancelEdit?.();
    else onCancelReply?.();

    setText('');
    setFile(null);
    setFormError('');
    setEmojiOpen(false);

    requestAnimationFrame(() => {
      resizeTextarea();
      textareaRef.current?.focus();
    });
  };

  return (
    <div className="relative z-30 w-full min-w-0 max-w-full shrink-0 border-t border-white/[0.04] bg-[#202c33] px-2 pt-2 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] sm:px-5 sm:pb-3">
      {/* REPLY / EDIT PREVIEW */}
      {(reply || editing) && (
        <div className="mb-2 flex min-w-0 items-center gap-2 overflow-hidden rounded-xl border-l-4 border-emerald-500 bg-[#111b21] px-2.5 py-2 sm:px-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            {editing ? <Pencil size={14} /> : <Reply size={14} />}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              {editing
                ? 'Modifier le message'
                : `Répondre à ${reply.sender_name || 'ce message'}`}
            </span>
            <span className="mt-0.5 block truncate text-xs text-slate-400">
              {editing
                ? 'Vous pouvez corriger le texte ci-dessous.'
                : reply.body || reply.attachment_name || 'Pièce jointe'}
            </span>
          </span>

          <button
            type="button"
            onClick={cancelContext}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400 active:scale-95"
            title="Annuler"
            aria-label="Annuler la réponse ou la modification"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* FILE PREVIEW */}
      {file && (
        <div className="mb-2 flex min-w-0 items-center gap-2 overflow-hidden rounded-xl bg-[#111b21] px-2.5 py-2 sm:px-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            {file.type.startsWith('image/') ? (
              <ImageIcon size={16} />
            ) : file.type.startsWith('audio/') ? (
              <Mic size={16} />
            ) : (
              <FileText size={16} />
            )}
          </span>

          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold text-slate-200">
              {file.name}
            </span>
            <span className="text-[10px] text-slate-400">
              {(file.size / 1024 / 1024).toFixed(2)} Mo
            </span>
          </span>

          <button
            type="button"
            onClick={removeFile}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-400 active:scale-95"
            title="Supprimer le fichier"
            aria-label="Supprimer le fichier joint"
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}

      {/* FORM ERROR */}
      {formError && (
        <p role="alert" className="mb-2 flex min-w-0 items-start gap-2 rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-semibold leading-5 text-rose-300 ring-1 ring-rose-500/30">
          <X size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">{formError}</span>
        </p>
      )}

      {/* COMPOSER FORM */}
      <form onSubmit={submit} className="flex w-full min-w-0 items-end gap-1.5 sm:gap-2">
        <div className="flex min-h-12 min-w-0 flex-1 items-end gap-0.5 rounded-3xl bg-[#2a3942] px-1.5 py-1 sm:gap-1.5 sm:px-2 sm:py-1.5">
          {/* EMOJI */}
          <div ref={emojiWrapperRef} className="relative shrink-0">
            <button
              type="button"
              disabled={disabled || busy || Boolean(editing)}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${
                emojiOpen
                  ? 'bg-white/10 text-emerald-400'
                  : 'text-slate-400 hover:text-white'
              }`}
              onClick={() => {
                setEmojiOpen(value => !value);
                setAttachOpen(false);
              }}
              title="Emojis"
              aria-label="Ouvrir le sélecteur d'emojis"
            >
              <Smile size={21} />
            </button>

            {emojiOpen && (
              <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.25rem)] left-2 z-[90] w-[min(360px,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#111b21] shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150 sm:absolute sm:bottom-[calc(100%+8px)] sm:left-0 sm:w-[min(340px,calc(100vw-2rem))]">
                <div className="flex items-center justify-between border-b border-white/5 bg-[#202c33] px-3 py-2">
                  <p className="text-xs font-bold text-white">Emojis</p>
                  <button
                    type="button"
                    onClick={() => setEmojiOpen(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white active:scale-95"
                    aria-label="Fermer les emojis"
                  >
                    <X size={14} />
                  </button>
                </div>
                <EmojiPicker
                  onEmojiClick={insertEmoji}
                  colorScheme="dark"
                  width="100%"
                  height={320}
                  previewConfig={{ showPreview: false }}
                  searchPlaceholder="Rechercher un emoji..."
                  lazyLoadEmojis
                />
              </div>
            )}
          </div>

          {/* ATTACH */}
          <div ref={attachWrapperRef} className="relative shrink-0">
            <button
              type="button"
              disabled={disabled || busy || Boolean(editing)}
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40 ${
                attachOpen
                  ? 'bg-white/10 text-emerald-400'
                  : 'text-slate-400 hover:text-white'
              }`}
              onClick={() => {
                setAttachOpen(value => !value);
                setEmojiOpen(false);
              }}
              title="Joindre un fichier"
              aria-label="Joindre un fichier"
            >
              <Paperclip size={19} />
            </button>

            {attachOpen && (
              <div className="absolute bottom-[calc(100%+8px)] left-0 z-[80] w-52 max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border border-white/10 bg-[#111b21] p-2 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150">
                <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Pièces jointes
                </p>

                <button
                  type="button"
                  onClick={() => chooseFile('image/*,video/*')}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:bg-white/10"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <ImageIcon size={16} />
                  </span>
                  Image / Vidéo
                </button>

                <button
                  type="button"
                  onClick={() =>
                    chooseFile('.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar')
                  }
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:bg-white/10"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
                    <FileText size={16} />
                  </span>
                  Document
                </button>

                <button
                  type="button"
                  onClick={() => chooseFile('audio/*')}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-200 transition hover:bg-white/5 active:bg-white/10"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                    <Mic size={16} />
                  </span>
                  Fichier audio
                </button>
              </div>
            )}
          </div>

          {/* TEXTAREA */}
          <textarea
            ref={textareaRef}
            value={text}
            onChange={event => {
              setText(event.target.value);
              setFormError('');
              onTyping?.();
              resizeTextarea();
            }}
            onKeyDown={handleKeyDown}
            rows={1}
            maxLength={10000}
            placeholder={editing ? 'Modifier le message...' : 'Entrez un message'}
            disabled={disabled || busy}
            className="max-h-32 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent px-1.5 py-2 text-[16px] leading-5 text-slate-100 outline-none placeholder:text-slate-400 disabled:opacity-60 sm:text-sm"
            aria-label="Écrire un message"
          />
        </div>

        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={onFile}
          disabled={disabled || busy}
        />

        {/* SEND BUTTON */}
        <button
          type="submit"
          disabled={
            disabled ||
            busy ||
            (!editing && !text.trim() && !file) ||
            (editing && !text.trim())
          }
          className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:bg-[#2a3942] disabled:text-slate-500 disabled:shadow-none sm:h-11 sm:w-11"
          title={editing ? 'Enregistrer' : 'Envoyer'}
          aria-label={editing ? 'Enregistrer' : 'Envoyer'}
        >
          {busy ? (
            <LoaderCircle size={19} className="animate-spin" />
          ) : editing ? (
            <Pencil size={17} />
          ) : (
            <Send size={18} />
          )}
        </button>
      </form>
    </div>
  );
}
