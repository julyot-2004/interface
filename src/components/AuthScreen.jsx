import { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  MessageCircle,
  Sparkles,
  UserRound,
  Mail,
  AtSign,
  ShieldCheck,
  Zap,
  Video,
  AlertCircle,
  LoaderCircle
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';

const inputClass =
  'min-h-12 w-full min-w-0 rounded-xl border border-white/10 bg-[#202c33] py-3 pl-11 pr-4 text-base font-medium text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 sm:rounded-2xl sm:text-sm';

const iconClass =
  'absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 transition-colors group-focus-within:text-emerald-400';

export default function AuthScreen() {
  const { login, register } = useAuth();

  const [mode, setMode] = useState('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    identity: '',
    password: '',
    username: '',
    email: '',
    displayName: ''
  });

  const update = (key, value) => {
    setForm(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();

    if (busy) return;

    setError('');
    setBusy(true);

    try {
      if (mode === 'login') {
        await login(form.identity.trim(), form.password);
      } else {
        await register({
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          displayName: form.displayName.trim()
        });
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Une erreur est survenue. Vérifiez le serveur et réessayez.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="
        relative flex min-h-screen w-full items-stretch justify-center
        overflow-x-hidden overflow-y-auto bg-[#0b141a]
        p-2 text-slate-100
        [min-height:100svh]
        sm:p-4
        lg:p-6
      "
    >
      {/* BACKGROUND DECORATION */}
      <div className="pointer-events-none fixed -right-32 -top-32 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl sm:h-96 sm:w-96" />

      <div className="pointer-events-none fixed -bottom-40 -left-32 h-80 w-80 rounded-full bg-teal-500/10 blur-3xl sm:h-[30rem] sm:w-[30rem]" />

      {/* MAIN CONTAINER */}
      <div
        className="
          relative mx-auto grid w-full max-w-6xl grid-cols-1
          overflow-hidden rounded-2xl bg-[#111b21]
          shadow-[0_30px_100px_-20px_rgba(0,0,0,0.8)]
          ring-1 ring-white/10
          min-h-[calc(100vh-1rem)]
          [min-height:calc(100svh-1rem)]
          sm:rounded-3xl
          sm:min-h-[calc(100vh-2rem)]
          sm:[min-height:calc(100svh-2rem)]
          lg:grid-cols-[1.05fr_.95fr]
          lg:min-h-[calc(100vh-3rem)]
          lg:[min-height:calc(100svh-3rem)]
        "
      >
        {/* DESKTOP LEFT PANEL */}
        <section className="relative hidden overflow-hidden bg-[#202c33] px-10 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-14">
          <div className="pointer-events-none absolute -right-24 -top-20 h-96 w-96 rounded-full border border-white/5" />

          <div className="pointer-events-none absolute -bottom-44 -left-28 h-[34rem] w-[34rem] rounded-full border border-white/5" />

          <div className="pointer-events-none absolute right-1/4 top-1/3 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />

          {/* LOGO */}
          <div className="relative flex items-center gap-3">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
              <MessageCircle size={25} strokeWidth={2.6} />

              <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#202c33] bg-emerald-300" />
            </span>

            <div className="min-w-0">
              <div className="font-display text-xl font-extrabold tracking-tight text-white">
                NovaChat
              </div>

              <div className="text-xs font-medium text-slate-400">
                Connectés autrement
              </div>
            </div>
          </div>

          {/* HERO */}
          <div className="relative max-w-lg">
            <div className="mb-7 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 backdrop-blur-sm">
              <Sparkles size={14} className="shrink-0" />
              <span>Une messagerie qui vous ressemble</span>
            </div>

            <h1 className="font-display text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-5xl">
              Les bonnes conversations{' '}
              <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
                changent tout.
              </span>
            </h1>

            <p className="mt-6 max-w-md text-base leading-7 text-slate-300">
              Échangez instantanément, partagez vos fichiers et retrouvez vos proches en audio ou en vidéo, où que vous soyez.
            </p>

            {/* FEATURES */}
            <div className="mt-8 grid grid-cols-2 gap-3">
              {[
                { icon: Zap, label: 'Temps réel' },
                { icon: Video, label: 'Audio & vidéo' },
                { icon: ShieldCheck, label: 'Sécurisé' },
                { icon: Sparkles, label: 'Moderne' }
              ].map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex min-w-0 items-center gap-2 rounded-xl border border-white/5 bg-[#111b21]/80 px-3 py-2.5 backdrop-blur-sm"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Icon size={14} />
                  </span>

                  <span className="truncate text-xs font-bold text-slate-200">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            {/* SOCIAL PROOF */}
            <div className="mt-10 flex items-center gap-4 rounded-2xl border border-white/5 bg-[#111b21]/80 p-4 backdrop-blur-md">
              <div className="flex shrink-0 -space-x-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#202c33] bg-emerald-500 text-xs font-bold text-white">
                  A
                </span>

                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#202c33] bg-teal-500 text-xs font-bold text-white">
                  M
                </span>

                <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#202c33] bg-indigo-500 text-xs font-bold text-white">
                  J
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-sm font-bold text-white">
                  Toujours proche, même à distance
                </p>

                <p className="mt-0.5 text-xs text-slate-400">
                  Messages et appels en temps réel
                </p>
              </div>
            </div>
          </div>

          {/* FOOTER */}
          <div className="relative flex flex-wrap justify-between gap-3 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} NovaChat</span>
            <span>Simple. Rapide. Humain.</span>
          </div>
        </section>

        {/* RIGHT PANEL */}
        <section className="relative flex min-w-0 items-center justify-center px-4 py-7 sm:px-8 sm:py-10 lg:px-10 xl:px-12">
          <div className="w-full min-w-0 max-w-md">
            {/* MOBILE LOGO */}
            <div className="mb-6 flex items-center gap-3 sm:mb-8 lg:hidden">
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 sm:h-12 sm:w-12">
                <MessageCircle size={24} strokeWidth={2.6} />

                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#111b21] bg-emerald-300" />
              </span>

              <div className="min-w-0">
                <div className="font-display text-xl font-extrabold tracking-tight text-white">
                  NovaChat
                </div>

                <div className="text-xs font-medium text-slate-400">
                  Connectés autrement
                </div>
              </div>
            </div>

            {/* HEADER */}
            <div className="mb-6 sm:mb-8">
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.18em] text-emerald-400 sm:mb-3 sm:text-xs sm:tracking-[.22em]">
                Bienvenue sur NovaChat
              </p>

              <h2 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {mode === 'login'
                  ? 'Ravi de vous revoir.'
                  : 'Créez votre espace.'}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-400">
                {mode === 'login'
                  ? 'Connectez-vous pour retrouver vos conversations.'
                  : 'Quelques informations et vous pourrez commencer à discuter.'}
              </p>
            </div>

            {/* TABS */}
            <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-[#0b141a] p-1 ring-1 ring-white/5 sm:mb-7 sm:rounded-2xl">
              <button
                type="button"
                onClick={() => changeMode('login')}
                className={`min-h-11 rounded-lg px-2 py-2.5 text-sm font-bold transition-all duration-200 sm:rounded-xl ${
                  mode === 'login'
                    ? 'bg-[#202c33] text-emerald-400 shadow-md ring-1 ring-white/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Connexion
              </button>

              <button
                type="button"
                onClick={() => changeMode('register')}
                className={`min-h-11 rounded-lg px-2 py-2.5 text-sm font-bold transition-all duration-200 sm:rounded-xl ${
                  mode === 'register'
                    ? 'bg-[#202c33] text-emerald-400 shadow-md ring-1 ring-white/10'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Inscription
              </button>
            </div>

            {/* FORM */}
            <form onSubmit={submit} className="space-y-4">
              {/* REGISTER FIELDS */}
              {mode === 'register' && (
                <div className="space-y-4 animate-fade-in">
                  {/* DISPLAY NAME */}
                  <label className="block min-w-0">
                    <span className="mb-2 block text-xs font-bold text-slate-300">
                      Nom affiché
                    </span>

                    <span className="group relative block">
                      <UserRound size={17} className={iconClass} />

                      <input
                        type="text"
                        className={inputClass}
                        value={form.displayName}
                        onChange={e =>
                          update('displayName', e.target.value)
                        }
                        placeholder="Votre nom"
                        minLength={2}
                        maxLength={80}
                        autoComplete="name"
                        required
                      />
                    </span>
                  </label>

                  {/* USERNAME */}
                  <label className="block min-w-0">
                    <span className="mb-2 block text-xs font-bold text-slate-300">
                      Nom d’utilisateur
                    </span>

                    <span className="group relative block">
                      <AtSign size={17} className={iconClass} />

                      <input
                        type="text"
                        className={inputClass}
                        value={form.username}
                        onChange={e =>
                          update('username', e.target.value)
                        }
                        placeholder="ex. jean_julyot"
                        minLength={3}
                        maxLength={32}
                        autoComplete="username"
                        required
                      />
                    </span>
                  </label>

                  {/* EMAIL */}
                  <label className="block min-w-0">
                    <span className="mb-2 block text-xs font-bold text-slate-300">
                      Adresse e-mail
                    </span>

                    <span className="group relative block">
                      <Mail size={17} className={iconClass} />

                      <input
                        type="email"
                        className={inputClass}
                        value={form.email}
                        onChange={e =>
                          update('email', e.target.value)
                        }
                        placeholder="vous@exemple.com"
                        autoComplete="email"
                        required
                      />
                    </span>
                  </label>
                </div>
              )}

              {/* LOGIN FIELD */}
              {mode === 'login' && (
                <label className="block min-w-0 animate-fade-in">
                  <span className="mb-2 block text-xs font-bold text-slate-300">
                    E-mail ou nom d’utilisateur
                  </span>

                  <span className="group relative block">
                    <UserRound size={17} className={iconClass} />

                    <input
                      type="text"
                      className={inputClass}
                      value={form.identity}
                      onChange={e =>
                        update('identity', e.target.value)
                      }
                      placeholder="Votre identifiant"
                      autoComplete="username"
                      required
                    />
                  </span>
                </label>
              )}

              {/* PASSWORD */}
              <label className="block min-w-0">
                <span className="mb-2 block text-xs font-bold text-slate-300">
                  Mot de passe
                </span>

                <span className="group relative block">
                  <LockKeyhole size={17} className={iconClass} />

                  <input
                    type={showPassword ? 'text' : 'password'}
                    className={`${inputClass} pr-12`}
                    value={form.password}
                    onChange={e =>
                      update('password', e.target.value)
                    }
                    placeholder="Au moins 8 caractères"
                    autoComplete={
                      mode === 'login'
                        ? 'current-password'
                        : 'new-password'
                    }
                    minLength={8}
                    required
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="
                      absolute right-2 top-1/2 flex h-10 w-10
                      -translate-y-1/2 items-center justify-center
                      rounded-lg text-slate-500 transition
                      hover:bg-white/10 hover:text-white
                      focus-visible:outline-none focus-visible:ring-2
                      focus-visible:ring-emerald-500
                    "
                  >
                    {showPassword
                      ? <EyeOff size={18} />
                      : <Eye size={18} />}
                  </button>
                </span>
              </label>

              {/* ERROR */}
              {error && (
                <div className="flex min-w-0 items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-3 text-sm font-medium text-rose-300 animate-fade-in sm:rounded-2xl sm:px-4">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
                    <AlertCircle size={14} />
                  </span>

                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    {error}
                  </span>
                </div>
              )}

              {/* SUBMIT */}
              <button
                type="submit"
                disabled={busy}
                className="
                  group relative mt-2 flex min-h-12 w-full
                  items-center justify-center gap-2 overflow-hidden
                  rounded-xl bg-emerald-500 px-4 py-3.5
                  text-sm font-bold text-white shadow-lg
                  shadow-emerald-500/25 transition-all
                  hover:bg-emerald-400 hover:shadow-xl
                  active:scale-[0.98]
                  disabled:cursor-not-allowed disabled:opacity-60
                  disabled:shadow-none sm:rounded-2xl
                "
              >
                <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />

                {busy ? (
                  <>
                    <LoaderCircle size={17} className="animate-spin" />
                    Veuillez patienter…
                  </>
                ) : (
                  <>
                    {mode === 'login'
                      ? 'Se connecter'
                      : 'Créer mon compte'}

                    <ArrowRight
                      size={17}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </>
                )}
              </button>
            </form>

            {/* SECURITY NOTE */}
            <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-[#202c33]/60 p-3 ring-1 ring-white/5 sm:mt-6 sm:rounded-2xl sm:p-3.5">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                <ShieldCheck size={13} />
              </span>

              <p className="min-w-0 flex-1 text-[11px] leading-5 text-slate-400">
                En continuant, vous acceptez d’utiliser NovaChat de manière responsable. Ne partagez jamais votre mot de passe.
              </p>
            </div>

            {/* MOBILE FOOTER */}
            <p className="mt-5 pb-2 text-center text-[11px] text-slate-500 sm:mt-6 lg:hidden">
              © {new Date().getFullYear()} NovaChat · Simple. Rapide. Humain.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}