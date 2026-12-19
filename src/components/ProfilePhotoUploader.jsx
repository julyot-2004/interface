import { useEffect, useState } from 'react';

import {
  Camera,
  Upload,
  Trash2,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Image as ImageIcon,
  Sparkles
} from 'lucide-react';

import api, { assetUrl } from '../lib/api';

export default function ProfilePhotoUploader({
  currentUser,
  onUserUpdated
}) {
  const [avatarUrl, setAvatarUrl] = useState(
    currentUser?.avatar_url ||
    currentUser?.avatarUrl ||
    null
  );

  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Synchroniser la photo quand le profil change.
  useEffect(() => {
    setAvatarUrl(
      currentUser?.avatar_url ||
      currentUser?.avatarUrl ||
      null
    );
  }, [
    currentUser?.avatar_url,
    currentUser?.avatarUrl
  ]);

  // Créer et libérer l'URL temporaire de prévisualisation.
  useEffect(() => {
    if (!selectedFile) {
      setPreview(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(selectedFile);

    setPreview(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const displayName =
    currentUser?.display_name ||
    currentUser?.username ||
    'Utilisateur';

  const initials = displayName
    .trim()
    .slice(0, 2)
    .toUpperCase();

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    setError('');
    setSuccess('');

    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Choisissez une image JPG, PNG ou WEBP.');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('La taille maximale autorisée est de 5 Mo.');
      event.target.value = '';
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload() {
    if (!selectedFile || loading) {
      if (!selectedFile) {
        setError('Veuillez choisir une image.');
      }

      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const formData = new FormData();

      formData.append('avatar', selectedFile);

      // Axios utilise le baseURL et le token définis dans api.js.
      const { data } = await api.post(
        '/profile/avatar',
        formData
      );

      if (!data.success || !data.user) {
        throw new Error(
          data.message ||
          'Impossible de télécharger la photo.'
        );
      }

      setAvatarUrl(
        data.user.avatar_url ||
        data.user.avatarUrl ||
        null
      );

      setSelectedFile(null);

      setSuccess('Photo de profil mise à jour.');

      onUserUpdated?.(data.user);

    } catch (err) {
      console.error('[PROFILE PHOTO UPLOAD]', err);

      setError(
        err.response?.data?.message ||
        (
          err.code === 'ERR_NETWORK'
            ? 'Impossible de contacter le serveur. Vérifiez le backend et la configuration CORS.'
            : err.message || 'Erreur pendant l’enregistrement.'
        )
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleRemove() {
    if (loading) return;

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const { data } = await api.delete('/profile/avatar');

      if (!data.success) {
        throw new Error(
          data.message ||
          'Suppression impossible.'
        );
      }

      setAvatarUrl(null);
      setSelectedFile(null);

      setSuccess('Photo de profil supprimée.');

      onUserUpdated?.({
        ...currentUser,
        avatar_url: null,
        avatarUrl: null
      });

    } catch (err) {
      console.error('[PROFILE PHOTO DELETE]', err);

      setError(
        err.response?.data?.message ||
        'Impossible de contacter le serveur.'
      );
    } finally {
      setLoading(false);
    }
  }

  const imageToDisplay = preview ||
    (avatarUrl ? assetUrl(avatarUrl) : null);

  return (
    <div
      className="
        relative w-full min-w-0 overflow-hidden
        rounded-2xl bg-[#202c33]
        p-4 text-slate-100 shadow-2xl
        ring-1 ring-white/10
        sm:rounded-3xl sm:p-6
      "
    >
      {/* DECORATIVE GLOW */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />

      {/* HEADER */}
      <div className="relative mb-5 flex min-w-0 items-start gap-3 sm:mb-6">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/25 sm:rounded-2xl">
          <Camera size={18} strokeWidth={2.5} />
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-extrabold tracking-tight text-white sm:text-lg">
            Photo de profil
          </h3>

          <p className="mt-1 text-xs leading-5 text-slate-400 sm:text-sm">
            Ajoutez une photo pour permettre aux autres utilisateurs de vous reconnaître.
          </p>
        </div>
      </div>

      {/* MAIN CONTENT */}
      <div className="relative flex min-w-0 flex-col items-center gap-5 sm:flex-row sm:items-start">
        {/* AVATAR PREVIEW */}
        <div className="relative shrink-0">
          <div
            className="
              group relative flex h-24 w-24
              items-center justify-center
              overflow-hidden rounded-full
              border-4 border-[#111b21]
              bg-emerald-500/15
              text-3xl font-extrabold text-emerald-400
              shadow-xl ring-1 ring-white/10
              sm:h-28 sm:w-28
            "
          >
            {imageToDisplay ? (
              <img
                key={imageToDisplay}
                src={imageToDisplay}
                alt="Photo de profil"
                draggable="false"
                className="
                  h-full w-full object-cover
                  transition-transform duration-300
                  group-hover:scale-105
                "
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              initials
            )}

            {/* CHANGE PHOTO OVERLAY */}
            <label
              className="
                absolute inset-0 flex cursor-pointer
                items-center justify-center
                bg-black/60 text-white
                opacity-0 backdrop-blur-[2px]
                transition-opacity duration-200
                group-hover:opacity-100
                focus-within:opacity-100
              "
            >
              <span className="flex flex-col items-center gap-1">
                <Upload size={20} />

                <span className="text-[10px] font-bold uppercase tracking-wider">
                  Changer
                </span>
              </span>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                disabled={loading}
                aria-label="Changer la photo de profil"
              />
            </label>
          </div>

          {/* SELECTED FILE INDICATOR */}
          {selectedFile && (
            <span className="absolute -bottom-1 -right-1 flex h-7 w-7 animate-scale-in items-center justify-center rounded-full border-2 border-[#202c33] bg-amber-500 text-white shadow-md">
              <Sparkles size={13} />
            </span>
          )}
        </div>

        {/* INFO & ACTIONS */}
        <div className="w-full min-w-0 flex-1 text-center sm:text-left">
          <p className="break-words text-base font-extrabold text-white">
            {displayName}
          </p>

          <p className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-400 sm:justify-start">
            <ImageIcon size={13} className="shrink-0" />
            <span>JPG, PNG ou WEBP · Maximum 5 Mo</span>
          </p>

          {/* ACTION BUTTONS */}
          <div className="mt-4 flex w-full flex-col justify-center gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:justify-start">
            <label
              className={`
                group inline-flex min-h-11 w-full
                cursor-pointer items-center justify-center
                gap-2 rounded-full bg-emerald-500
                px-4 py-2.5 text-sm font-bold text-white
                shadow-lg shadow-emerald-500/25
                transition-all hover:bg-emerald-400
                hover:shadow-xl active:scale-95
                sm:w-auto
                ${loading ? 'pointer-events-none opacity-50' : ''}
              `}
            >
              <Camera
                size={15}
                className="shrink-0 transition-transform group-hover:rotate-6"
              />

              <span>Choisir une photo</span>

              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
                disabled={loading}
                aria-label="Choisir une photo de profil"
              />
            </label>

            {selectedFile && (
              <button
                type="button"
                onClick={handleUpload}
                disabled={loading}
                className="
                  group inline-flex min-h-11 w-full
                  animate-fade-in items-center
                  justify-center gap-2 rounded-full
                  bg-white px-4 py-2.5 text-sm
                  font-bold text-slate-900 shadow-lg
                  transition-all hover:bg-slate-100
                  active:scale-95 disabled:cursor-not-allowed
                  disabled:opacity-50 sm:w-auto
                "
              >
                {loading ? (
                  <>
                    <LoaderCircle
                      size={15}
                      className="animate-spin"
                    />

                    Enregistrement…
                  </>
                ) : (
                  <>
                    <CheckCircle2
                      size={15}
                      className="transition-transform group-hover:scale-110"
                    />

                    Enregistrer
                  </>
                )}
              </button>
            )}

            {avatarUrl && !selectedFile && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={loading}
                className="
                  group inline-flex min-h-11 w-full
                  items-center justify-center gap-2
                  rounded-full bg-rose-500/15
                  px-4 py-2.5 text-sm font-bold
                  text-rose-400 ring-1 ring-rose-500/30
                  transition-all hover:bg-rose-500/25
                  active:scale-95 disabled:cursor-not-allowed
                  disabled:opacity-50 sm:w-auto
                "
              >
                <Trash2
                  size={15}
                  className="transition-transform group-hover:scale-110"
                />

                Supprimer
              </button>
            )}
          </div>
        </div>
      </div>

      {/* SELECTED FILE INFO */}
      {selectedFile && (
        <div className="relative mt-5 flex min-w-0 animate-fade-in items-center gap-2.5 rounded-xl bg-amber-500/10 px-3 py-3 ring-1 ring-amber-500/25 sm:rounded-2xl sm:px-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
            <ImageIcon size={15} />
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-amber-200">
              {selectedFile.name}
            </p>

            <p className="text-[10px] font-semibold text-amber-400/80">
              Prête à être enregistrée · {(selectedFile.size / 1024).toFixed(0)} Ko
            </p>
          </div>
        </div>
      )}

      {/* ERROR */}
      {error && (
        <div className="relative mt-4 flex min-w-0 animate-fade-in items-start gap-2.5 rounded-xl bg-rose-500/10 px-3 py-3 ring-1 ring-rose-500/25 sm:rounded-2xl sm:px-4">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
            <AlertCircle size={14} />
          </span>

          <p className="min-w-0 flex-1 break-words text-sm font-medium text-rose-300 [overflow-wrap:anywhere]">
            {error}
          </p>
        </div>
      )}

      {/* SUCCESS */}
      {success && (
        <div className="relative mt-4 flex min-w-0 animate-fade-in items-start gap-2.5 rounded-xl bg-emerald-500/10 px-3 py-3 ring-1 ring-emerald-500/25 sm:rounded-2xl sm:px-4">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 size={14} />
          </span>

          <p className="min-w-0 flex-1 break-words text-sm font-medium text-emerald-300">
            {success}
          </p>
        </div>
      )}
    </div>
  );
}