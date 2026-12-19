import { useEffect, useMemo, useState } from 'react';
import {
  MessageCircle,
  Search,
  Plus,
  MoreHorizontal,
  LogOut,
  Users,
  X,
  ArrowRight,
  Check,
  LoaderCircle,
  MessagesSquare,
  Camera,
  Sparkles,
  ChevronRight,
  UserPlus,
  Phone,
  CircleDot,
  Radio,
  Bell,
  Star,
  SlidersHorizontal
} from 'lucide-react';

import Avatar from './Avatar';
import ProfilePhotoUploader from './ProfilePhotoUploader';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';

// ==========================================
// NEW CONVERSATION MODAL
// ==========================================

function NewConversationModal({ onClose, onCreate, initialTab = 'direct' }) {
  const [tab, setTab] = useState(initialTab);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const searchTerm = term.trim();

    if (searchTerm.length < 2) {
      setResults([]);
      setLoading(false);
      return undefined;
    }

    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');

      try {
        const { data } = await api.get('/users/search', {
          params: { q: searchTerm }
        });

        if (active) {
          setResults(Array.isArray(data?.users) ? data.users : []);
        }
      } catch (err) {
        console.error('[USER SEARCH]', err);
        if (active) {
          setResults([]);
          setError(
            err.response?.data?.message ||
              'Impossible de rechercher les utilisateurs.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [term]);

  const toggle = person => {
    setSelected(previous =>
      previous.some(item => item.id === person.id)
        ? previous.filter(item => item.id !== person.id)
        : [...previous, person]
    );
    setError('');
  };

  const submit = async person => {
    if (busy) return;
    setError('');

    const group = tab === 'group';
    const ids = group
      ? selected.map(item => item.id)
      : person?.id
        ? [person.id]
        : [];

    if (group && (!title.trim() || ids.length < 1)) {
      setError('Donnez un nom au groupe et choisissez au moins un membre.');
      return;
    }

    if (!group && !person?.id) {
      setError('Veuillez sélectionner un utilisateur.');
      return;
    }

    setBusy(true);
    try {
      await onCreate({
        type: group ? 'group' : 'direct',
        participantIds: ids,
        ...(group ? { title: title.trim() } : {})
      });
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message || err.message || 'Création impossible.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center overflow-y-auto bg-black/75 p-0 backdrop-blur-md animate-fade-in sm:items-center sm:p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section className="flex max-h-[94dvh] min-h-[min(520px,75dvh)] w-full min-w-0 flex-col overflow-hidden rounded-t-[1.75rem] bg-[#111b21] text-slate-100 shadow-2xl ring-1 ring-white/10 sm:my-auto sm:max-h-[min(760px,calc(100dvh-2rem))] sm:min-h-[560px] sm:max-w-lg sm:rounded-3xl">
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" />

        {/* HEADER */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#202c33] px-4 py-3.5 sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25">
              <Sparkles size={18} strokeWidth={2.5} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-extrabold tracking-tight text-white sm:text-lg">
                Nouvelle conversation
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400 sm:text-xs">
                Trouvez une personne ou créez un groupe.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white active:scale-95 disabled:opacity-40"
            aria-label="Fermer"
            title="Fermer"
          >
            <X size={19} />
          </button>
        </header>

        {/* TABS */}
        <div className="grid shrink-0 grid-cols-2 gap-1.5 bg-[#0b141a] p-2.5 sm:p-3">
          <button
            type="button"
            onClick={() => {
              setTab('direct');
              setSelected([]);
              setError('');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-xs font-bold transition-all sm:rounded-2xl sm:text-sm ${
              tab === 'direct'
                ? 'bg-[#202c33] text-emerald-400 shadow-md ring-1 ring-emerald-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageCircle size={15} /> Message privé
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('group');
              setSelected([]);
              setError('');
            }}
            className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-xs font-bold transition-all sm:rounded-2xl sm:text-sm ${
              tab === 'group'
                ? 'bg-[#202c33] text-emerald-400 shadow-md ring-1 ring-emerald-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users size={15} /> Créer un groupe
          </button>
        </div>

        {/* GROUP TITLE */}
        {tab === 'group' && (
          <div className="shrink-0 px-4 pt-3 sm:px-6 sm:pt-4">
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20 text-[9px] font-black text-emerald-400">
                1
              </span>
              Nom du groupe
            </label>
            <input
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#202c33] px-4 py-3 text-base font-medium text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 sm:rounded-2xl sm:text-sm"
              placeholder="Ex. Équipe projet"
              maxLength={100}
              value={title}
              onChange={event => setTitle(event.target.value)}
            />
          </div>
        )}

        {/* SEARCH */}
        <div className="shrink-0 px-4 pb-3 pt-3 sm:px-6 sm:pt-5">
          <div className="relative">
            <Search
              size={17}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#202c33] py-3 pl-11 pr-4 text-base font-medium text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 sm:rounded-2xl sm:text-sm"
              placeholder="Rechercher par nom ou @identifiant…"
              value={term}
              onChange={event => {
                setTerm(event.target.value);
                setError('');
              }}
            />
          </div>
        </div>

        {/* SELECTED MEMBERS */}
        {tab === 'group' && selected.length > 0 && (
          <div className="flex shrink-0 flex-wrap gap-2 px-4 pb-3 sm:px-6">
            {selected.map(person => (
              <button
                type="button"
                key={person.id}
                onClick={() => toggle(person)}
                className="group inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500/25 active:scale-95"
              >
                <span className="max-w-[180px] truncate">{person.display_name}</span>
                <X size={12} className="shrink-0 opacity-60 transition group-hover:opacity-100" />
              </button>
            ))}
          </div>
        )}

        {/* RESULTS */}
        <div className="min-h-24 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2 pb-3 sm:px-3">
          {loading && (
            <div className="flex justify-center py-10 text-emerald-400">
              <LoaderCircle className="animate-spin" size={24} />
            </div>
          )}

          {!loading && term.trim().length < 2 && (
            <div className="px-3 py-8 text-center sm:py-12">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#202c33] text-slate-500 sm:h-16 sm:w-16 sm:rounded-3xl">
                <Users size={26} />
              </span>
              <p className="mt-4 text-sm font-bold text-slate-400">
                Saisissez au moins 2 caractères.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Les utilisateurs correspondants apparaîtront ici.
              </p>
            </div>
          )}

          {!loading && term.trim().length >= 2 && results.length === 0 && !error && (
            <div className="px-3 py-8 text-center sm:py-12">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#202c33] text-slate-500">
                <Search size={22} />
              </span>
              <p className="mt-3 text-sm font-semibold text-slate-500">
                Aucun utilisateur trouvé.
              </p>
            </div>
          )}

          {results.map(person => {
            const chosen = selected.some(item => item.id === person.id);
            return (
              <button
                type="button"
                key={person.id}
                onClick={() => (tab === 'group' ? toggle(person) : submit(person))}
                disabled={busy}
                className={`mb-1 flex min-h-[64px] w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-150 sm:rounded-2xl ${
                  chosen
                    ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30'
                    : 'hover:bg-[#202c33] active:scale-[0.99]'
                } disabled:cursor-wait disabled:opacity-50`}
              >
                <Avatar user={person} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">
                    {person.display_name}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-400">
                    @{person.username}{person.about ? ` · ${person.about}` : ''}
                  </span>
                </span>
                {tab === 'group' ? (
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      chosen
                        ? 'border-emerald-500 bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                        : 'border-slate-600 text-transparent'
                    }`}
                  >
                    <Check size={14} strokeWidth={3} />
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-400 sm:px-3">
                    {busy ? 'Ouverture…' : 'Écrire'}
                    <ChevronRight size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* ERROR */}
        {error && (
          <p className="mx-4 mb-2 shrink-0 rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-400 ring-1 ring-rose-500/30 sm:mx-6">
            {error}
          </p>
        )}

        {/* CREATE GROUP */}
        {tab === 'group' && (
          <div className="shrink-0 border-t border-white/10 bg-[#202c33] p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:p-4">
            <button
              type="button"
              className="group flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition-all hover:shadow-xl hover:shadow-emerald-600/30 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none sm:rounded-2xl"
              disabled={busy || !title.trim() || !selected.length}
              onClick={() => submit()}
            >
              {busy ? 'Création…' : `Créer le groupe (${selected.length})`}
              {busy ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              )}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

// ==========================================
// HELPERS
// ==========================================

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  return date.toLocaleDateString([], {
    day: '2-digit',
    month: 'short'
  });
}

// ==========================================
// SIDEBAR
// ==========================================

export default function Sidebar({
  user,
  conversations = [],
  activeId,
  onSelect,
  presence,
  onLogout,
  onCreateConversation,
  mobileHidden = false
}) {
  const [query, setQuery] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [newConversationTab, setNewConversationTab] = useState('direct');
  const [showMenu, setShowMenu] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [quickPanel, setQuickPanel] = useState(null);
  const [filter, setFilter] = useState('all');
  const [favoriteIds, setFavoriteIds] = useState(new Set());
  const [favoritesReady, setFavoritesReady] = useState(false);

  const { updateUser } = useAuth();
  const favoriteStorageKey = `socialmg:favorites:${user?.id || 'anonymous'}`;
  const safeConversations = Array.isArray(conversations) ? conversations : [];

  // LOAD FAVORITES
  useEffect(() => {
    setFavoritesReady(false);
    try {
      const saved = localStorage.getItem(favoriteStorageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      setFavoriteIds(new Set(Array.isArray(parsed) ? parsed : []));
    } catch (error) {
      console.error('[SIDEBAR FAVORITES LOAD]', error);
      setFavoriteIds(new Set());
    } finally {
      setFavoritesReady(true);
    }
  }, [favoriteStorageKey]);

  // SAVE FAVORITES
  useEffect(() => {
    if (!favoritesReady) return;
    try {
      localStorage.setItem(favoriteStorageKey, JSON.stringify([...favoriteIds]));
    } catch (error) {
      console.error('[SIDEBAR FAVORITES SAVE]', error);
    }
  }, [favoriteIds, favoritesReady, favoriteStorageKey]);

  // FILTER CONVERSATIONS
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return safeConversations.filter(item => {
      const name = (item.displayName || '').toLowerCase();
      const message = (item.last_message || '').toLowerCase();
      const matchesSearch = !term || name.includes(term) || message.includes(term);
      const matchesFilter =
        filter === 'all' ||
        (filter === 'unread' && (item.unread_count || 0) > 0) ||
        (filter === 'groups' && item.type === 'group') ||
        (filter === 'favorites' && favoriteIds.has(item.id));
      return matchesSearch && matchesFilter;
    });
  }, [safeConversations, query, filter, favoriteIds]);

  // COUNTS
  const counts = useMemo(() => {
    const unread = safeConversations.filter(item => (item.unread_count || 0) > 0).length;
    const groups = safeConversations.filter(item => item.type === 'group').length;
    const favorites = safeConversations.filter(item => favoriteIds.has(item.id)).length;
    return { all: safeConversations.length, unread, groups, favorites };
  }, [safeConversations, favoriteIds]);

  // UNREAD CONVERSATIONS
  const unreadConversations = useMemo(
    () =>
      safeConversations
        .filter(item => (item.unread_count || 0) > 0)
        .sort(
          (a, b) =>
            new Date(b.last_message_at || 0) - new Date(a.last_message_at || 0)
        ),
    [safeConversations]
  );

  // DIRECT CONVERSATIONS FOR CALLS PANEL
  const directConversations = useMemo(
    () => safeConversations.filter(item => item.type !== 'group' && item.otherUser),
    [safeConversations]
  );

  // FIND EXISTING AI CONVERSATION
  const assistantConversation = useMemo(
    () =>
      safeConversations.find(item => {
        const name = (item.displayName || '').toLowerCase();
        return (
          item.type === 'ai' ||
          name.includes('nova ai') ||
          name.includes('meta ai') ||
          name.includes('assistant')
        );
      }),
    [safeConversations]
  );

  // UPDATE AUTH USER AFTER PHOTO UPLOAD
  const handleProfileUpdated = updatedUser => {
    updateUser({ ...user, ...updatedUser });
  };

  // OPEN NEW CONVERSATION
  const openNewConversation = (tab = 'direct') => {
    setNewConversationTab(tab);
    setShowNew(true);
    setShowMenu(false);
    setShowFilterMenu(false);
    setShowNotifications(false);
    setQuickPanel(null);
  };

  const closeNewConversation = () => {
    setShowNew(false);
    setNewConversationTab('direct');
  };

  // OPEN CONVERSATION
  const openConversation = conversation => {
    if (!conversation) return;
    onSelect?.(conversation);
    setShowNotifications(false);
    setShowFilterMenu(false);
    setQuickPanel(null);
  };

  // TOGGLE FAVORITE
  const toggleFavorite = conversationId => {
    setFavoriteIds(previous => {
      const next = new Set(previous);
      if (next.has(conversationId)) next.delete(conversationId);
      else next.add(conversationId);
      return next;
    });
  };

  // FILTER ACTION
  const applyFilter = nextFilter => {
    setFilter(nextFilter);
    setShowFilterMenu(false);
    setQuickPanel(null);
  };

  const openQuickPanel = panel => {
    setQuickPanel(panel);
    setShowNotifications(false);
    setShowFilterMenu(false);
    setShowMenu(false);
  };

  const showChats = () => {
    setQuickPanel(null);
    setFilter('all');
    setQuery('');
    setShowNotifications(false);
    setShowFilterMenu(false);
  };

  return (
    <>
      <aside
        className={`${mobileHidden ? 'hidden md:flex' : 'flex'} relative h-full min-h-0 w-full min-w-0 max-w-full shrink-0 overflow-hidden bg-[#0b141a] text-slate-100 md:w-[380px] lg:w-[420px]`}
      >
        {/* DESKTOP ICON RAIL */}
        <nav className="hidden h-full w-[68px] shrink-0 flex-col items-center justify-between border-r border-white/5 bg-[#0b141a] py-4 lg:flex">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={showChats}
              className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                !quickPanel && filter === 'all'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-500 hover:bg-white/5 hover:text-slate-200'
              }`}
              title="Discussions"
              aria-label="Discussions"
            >
              <MessagesSquare size={20} />
              {counts.unread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-[#0b141a]">
                  {counts.unread > 99 ? '99+' : counts.unread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => openQuickPanel('calls')}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                quickPanel === 'calls'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-500 hover:bg-white/5 hover:text-slate-200'
              }`}
              title="Appels"
              aria-label="Appels"
            >
              <Phone size={19} />
            </button>
            <button
              type="button"
              onClick={() => openQuickPanel('status')}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                quickPanel === 'status'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-500 hover:bg-white/5 hover:text-slate-200'
              }`}
              title="Statuts"
              aria-label="Statuts"
            >
              <CircleDot size={19} />
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter('groups');
                setQuery('');
                setQuickPanel(null);
              }}
              className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                filter === 'groups' && !quickPanel
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-500 hover:bg-white/5 hover:text-slate-200'
              }`}
              title="Groupes"
              aria-label="Groupes"
            >
              <Radio size={19} />
              {counts.groups > 0 && (
                <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => openNewConversation('group')}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-slate-500 transition hover:bg-white/5 hover:text-slate-200"
              title="Créer un groupe"
              aria-label="Créer un groupe"
            >
              <Users size={19} />
            </button>
            <div className="my-2 h-px w-8 bg-white/10" />
            <button
              type="button"
              onClick={() => openQuickPanel('assistant')}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                quickPanel === 'assistant'
                  ? 'bg-violet-500/15 text-violet-400'
                  : 'text-violet-400 hover:bg-violet-500/15'
              }`}
              title="Nova AI"
              aria-label="Nova AI"
            >
              <Sparkles size={19} />
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setShowProfile(true)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-slate-500 transition hover:bg-white/5 hover:text-slate-200"
              title="Mon profil"
              aria-label="Mon profil"
            >
              <Camera size={19} />
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-slate-500 transition hover:bg-rose-500/15 hover:text-rose-400"
              title="Déconnexion"
              aria-label="Déconnexion"
            >
              <LogOut size={19} />
            </button>
            <div className="mt-2">
              <Avatar user={user} size="sm" online />
            </div>
          </div>
        </nav>

        {/* MAIN COLUMN */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-[#111b21]">
          {/* HEADER */}
          <header className="relative z-30 flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.04] px-3 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-5 sm:pt-5 lg:border-0">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 sm:h-10 sm:w-10 sm:rounded-2xl">
                <MessageCircle size={20} strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                  SocialMG
                </h1>
                <p className="hidden text-[10px] font-medium text-slate-500 sm:block">
                  Vos conversations, au même endroit
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              {/* NOTIFICATIONS */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(value => !value);
                    setShowMenu(false);
                    setShowFilterMenu(false);
                    setQuickPanel(null);
                  }}
                  className={`relative flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/5 hover:text-white active:scale-95 ${
                    showNotifications ? 'bg-white/5 text-emerald-400' : 'text-slate-400'
                  }`}
                  title="Notifications"
                  aria-label="Notifications"
                >
                  <Bell size={19} />
                  {counts.unread > 0 && (
                    <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white ring-2 ring-[#111b21]">
                      {counts.unread > 9 ? '9+' : counts.unread}
                    </span>
                  )}
                </button>

                {showNotifications && (
                  <>
                    <button
                      type="button"
                      aria-label="Fermer les notifications"
                      className="fixed inset-0 z-20 cursor-default"
                      onClick={() => setShowNotifications(false)}
                    />
                    <div className="absolute right-0 top-12 z-30 w-[min(340px,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#202c33] shadow-2xl animate-scale-in">
                      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                        <div>
                          <p className="text-sm font-extrabold text-white">Notifications</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">Conversations non lues</p>
                        </div>
                        <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-bold text-emerald-400">
                          {counts.unread}
                        </span>
                      </div>
                      <div className="max-h-[min(20rem,55dvh)] overflow-y-auto overscroll-contain p-2">
                        {unreadConversations.length === 0 ? (
                          <div className="px-4 py-8 text-center">
                            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 text-slate-500">
                              <Bell size={21} />
                            </span>
                            <p className="mt-3 text-xs font-semibold text-slate-300">Aucune notification non lue</p>
                            <p className="mt-1 text-[11px] text-slate-500">Vous êtes à jour.</p>
                          </div>
                        ) : (
                          unreadConversations.map(conversation => (
                            <button
                              type="button"
                              key={conversation.id}
                              onClick={() => openConversation(conversation)}
                              className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl p-3 text-left transition hover:bg-white/5"
                            >
                              <Avatar
                                user={
                                  conversation.type === 'group'
                                    ? {
                                        display_name: conversation.displayName,
                                        avatar_url: conversation.avatar_url
                                      }
                                    : conversation.otherUser
                                }
                                size="md"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs font-bold text-white">{conversation.displayName}</span>
                                <span className="mt-1 block truncate text-[11px] text-slate-400">
                                  {conversation.last_message || 'Nouveau message'}
                                </span>
                              </span>
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-extrabold text-white">
                                {conversation.unread_count > 99 ? '99+' : conversation.unread_count}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                      {unreadConversations.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowNotifications(false);
                            setFilter('unread');
                            setQuery('');
                          }}
                          className="w-full border-t border-white/10 px-4 py-3 text-xs font-bold text-emerald-400 transition hover:bg-white/5"
                        >
                          Voir toutes les discussions non lues
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* USER MENU */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(value => !value);
                    setShowNotifications(false);
                    setShowFilterMenu(false);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/5 hover:text-white active:scale-95"
                  title="Menu"
                  aria-label="Menu"
                >
                  <MoreHorizontal size={21} />
                </button>
                {showMenu && (
                  <>
                    <button
                      type="button"
                      aria-label="Fermer le menu"
                      className="fixed inset-0 z-10 cursor-default"
                      onClick={() => setShowMenu(false)}
                    />
                    <div className="absolute right-0 top-12 z-20 w-[min(14rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-white/10 bg-[#202c33] p-1.5 shadow-2xl animate-scale-in origin-top-right">
                      <div className="rounded-xl bg-white/5 px-3 py-2.5">
                        <p className="truncate text-sm font-extrabold text-white">{user?.display_name}</p>
                        <p className="truncate text-xs text-slate-400">@{user?.username}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMenu(false);
                          setShowProfile(true);
                        }}
                        className="mt-1 flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                      >
                        <Camera size={16} className="text-emerald-400" /> Modifier mon profil
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMenu(false);
                          openNewConversation('direct');
                        }}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                      >
                        <MessageCircle size={16} className="text-sky-400" /> Nouvelle discussion
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowMenu(false);
                          openNewConversation('group');
                        }}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-slate-200 transition hover:bg-white/5"
                      >
                        <Users size={16} className="text-violet-400" /> Créer un groupe
                      </button>
                      <button
                        type="button"
                        onClick={onLogout}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-rose-400 transition hover:bg-rose-500/10"
                      >
                        <LogOut size={16} /> Déconnexion
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* NEW CONVERSATION */}
              <button
                type="button"
                onClick={() => openNewConversation('direct')}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30 transition hover:bg-emerald-400 active:scale-95"
                title="Nouvelle conversation"
                aria-label="Nouvelle conversation"
              >
                <Plus size={20} strokeWidth={2.5} />
              </button>
            </div>
          </header>

          {/* SEARCH */}
          <div className="shrink-0 px-3 pb-3 sm:px-5">
            <div className="group flex min-h-11 items-center gap-2.5 rounded-full bg-[#202c33] px-3.5 py-2.5 transition focus-within:ring-2 focus-within:ring-emerald-500/30 sm:px-4">
              <Search size={17} className="shrink-0 text-slate-500 transition group-focus-within:text-emerald-400" />
              <input
                value={query}
                onChange={event => {
                  setQuery(event.target.value);
                  setQuickPanel(null);
                }}
                placeholder="Rechercher une discussion"
                className="min-w-0 flex-1 bg-transparent text-base font-medium text-white outline-none placeholder:text-slate-500 sm:text-sm"
                aria-label="Rechercher une discussion"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-white/10 hover:text-white"
                  title="Effacer la recherche"
                  aria-label="Effacer la recherche"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* FILTER PILLS */}
          <div className="relative flex shrink-0 items-center gap-2 overflow-x-auto px-3 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-5">
            {[
              { id: 'all', label: 'Tout', count: null },
              { id: 'unread', label: 'Non lues', count: counts.unread },
              { id: 'favorites', label: 'Favoris', count: counts.favorites },
              { id: 'groups', label: 'Groupes', count: counts.groups }
            ].map(item => {
              const active = filter === item.id && !quickPanel;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyFilter(item.id)}
                  className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30'
                      : 'bg-[#202c33] text-slate-300 hover:bg-[#2a3942]'
                  }`}
                >
                  {item.label}
                  {item.count !== null && item.count > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold ${active ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-300'}`}>
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  )}
                </button>
              );
            })}

            {/* ADD FILTER MENU */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowFilterMenu(value => !value);
                  setShowNotifications(false);
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                  showFilterMenu
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-[#202c33] text-slate-400 hover:bg-[#2a3942] hover:text-white'
                }`}
                title="Ajouter un filtre"
                aria-label="Ajouter un filtre"
              >
                <SlidersHorizontal size={15} />
              </button>
              {showFilterMenu && (
                <>
                  <button
                    type="button"
                    aria-label="Fermer les filtres"
                    className="fixed inset-0 z-20 cursor-default"
                    onClick={() => setShowFilterMenu(false)}
                  />
                  <div className="absolute right-0 top-10 z-30 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#202c33] p-1.5 shadow-2xl animate-scale-in">
                    <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Filtrer les discussions
                    </p>
                    {[
                      { id: 'all', label: 'Toutes', icon: MessagesSquare },
                      { id: 'unread', label: 'Non lues', icon: Bell },
                      { id: 'favorites', label: 'Favoris', icon: Star },
                      { id: 'groups', label: 'Groupes', icon: Users }
                    ].map(item => {
                      const Icon = item.icon;
                      return (
                        <button
                          type="button"
                          key={item.id}
                          onClick={() => applyFilter(item.id)}
                          className={`flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition ${
                            filter === item.id
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <Icon size={15} /> {item.label}
                          {filter === item.id && <Check size={14} className="ml-auto" />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* CONTENT AREA */}
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            {/* QUICK PANELS */}
            {quickPanel && (
              <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-4 sm:px-4">
                <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#202c33] px-3 py-3 sm:px-4 sm:py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                      {quickPanel === 'calls' && <Phone size={19} />}
                      {quickPanel === 'status' && <CircleDot size={19} />}
                      {quickPanel === 'assistant' && <Sparkles size={19} />}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-white">
                        {quickPanel === 'calls' && 'Appels'}
                        {quickPanel === 'status' && 'Statuts'}
                        {quickPanel === 'assistant' && 'Nova AI'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {quickPanel === 'calls' && 'Choisissez une discussion pour appeler.'}
                        {quickPanel === 'status' && 'Informations de votre profil.'}
                        {quickPanel === 'assistant' && 'Assistant intelligent'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickPanel(null)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white"
                    title="Fermer"
                    aria-label="Fermer le panneau"
                  >
                    <X size={17} />
                  </button>
                </div>

                {/* CALLS PANEL */}
                {quickPanel === 'calls' && (
                  <>
                    <p className="mb-3 px-1 text-xs font-semibold text-slate-400">Conversations privées</p>
                    {directConversations.length === 0 ? (
                      <div className="py-12 text-center">
                        <Phone size={28} className="mx-auto text-slate-600" />
                        <p className="mt-3 text-sm font-bold text-slate-300">Aucune discussion disponible</p>
                        <p className="mt-1 text-xs text-slate-500">Commencez une conversation pour contacter quelqu'un.</p>
                      </div>
                    ) : (
                      directConversations.map(conversation => (
                        <button
                          type="button"
                          key={conversation.id}
                          onClick={() => openConversation(conversation)}
                          className="mb-1 flex min-h-16 w-full min-w-0 items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-[#202c33]"
                        >
                          <Avatar user={conversation.otherUser} size="lg" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-bold text-white">{conversation.displayName}</span>
                            <span className="mt-1 block truncate text-xs text-slate-400">Ouvrir la discussion</span>
                          </span>
                          <Phone size={17} className="shrink-0 text-emerald-400" />
                        </button>
                      ))
                    )}
                    <p className="mt-4 rounded-xl bg-white/[0.03] px-3 py-3 text-[11px] leading-5 text-slate-500">
                      Ouvrez une discussion, puis utilisez les boutons d'appel audio ou vidéo disponibles dans la fenêtre de chat.
                    </p>
                  </>
                )}

                {/* STATUS PANEL */}
                {quickPanel === 'status' && (
                  <div className="rounded-2xl border border-white/5 bg-[#202c33] p-4 text-center sm:p-5">
                    <Avatar user={user} size="xl" online />
                    <p className="mt-3 text-sm font-extrabold text-white">{user?.display_name}</p>
                    <p className="mt-1 text-xs text-slate-400">@{user?.username}</p>
                    <p className="mt-4 text-xs leading-5 text-slate-400">
                      La gestion et la publication des statuts nécessitent un module dédié. Vous pouvez déjà modifier votre profil et votre photo.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickPanel(null);
                        setShowProfile(true);
                      }}
                      className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-400"
                    >
                      <Camera size={15} /> Modifier mon profil
                    </button>
                  </div>
                )}

                {/* AI PANEL */}
                {quickPanel === 'assistant' && (
                  <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-500/10 to-[#202c33] p-4 text-center sm:p-5">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
                      <Sparkles size={25} />
                    </span>
                    <p className="mt-4 text-sm font-extrabold text-white">Nova AI</p>
                    {assistantConversation ? (
                      <>
                        <p className="mt-2 text-xs leading-5 text-slate-400">
                          Une conversation avec un assistant IA est disponible.
                        </p>
                        <button
                          type="button"
                          onClick={() => openConversation(assistantConversation)}
                          className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-violet-400"
                        >
                          Ouvrir Nova AI <ChevronRight size={15} />
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-xs leading-5 text-slate-400">
                        Aucune conversation IA n'est enregistrée dans cette liste. Le bouton est prêt à ouvrir une conversation dès que le module Nova AI sera relié à cette Sidebar.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* CONVERSATION LIST */}
            {!quickPanel && (
              <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-2">
                {filtered.length === 0 && (
                  <div className="px-4 py-10 text-center sm:px-5 sm:py-14">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#202c33] text-slate-500 sm:h-16 sm:w-16 sm:rounded-3xl">
                      <MessagesSquare size={26} />
                    </span>
                    <p className="mt-4 text-sm font-bold text-slate-300">
                      {query
                        ? 'Aucun résultat'
                        : filter === 'unread'
                          ? 'Aucune discussion non lue'
                          : filter === 'favorites'
                            ? 'Aucun favori'
                            : filter === 'groups'
                              ? 'Aucun groupe'
                              : 'Aucune conversation'}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {query
                        ? 'Essayez un autre mot-clé.'
                        : filter === 'favorites'
                          ? 'Ajoutez des discussions à vos favoris avec le bouton à droite de chaque conversation.'
                          : 'Lancez une nouvelle discussion pour commencer.'}
                    </p>
                    {filter === 'all' && !query && (
                      <button
                        type="button"
                        onClick={() => openNewConversation('direct')}
                        className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-emerald-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-emerald-500/25 transition hover:bg-emerald-400 active:scale-95"
                      >
                        <UserPlus size={14} /> Démarrer une conversation
                      </button>
                    )}
                    {filter === 'favorites' && (
                      <button
                        type="button"
                        onClick={() => applyFilter('all')}
                        className="mt-4 min-h-10 rounded-full bg-[#202c33] px-4 py-2 text-xs font-bold text-slate-300 transition hover:bg-[#2a3942]"
                      >
                        Voir toutes les discussions
                      </button>
                    )}
                  </div>
                )}

                {filtered.map(conversation => {
                  const other = conversation.otherUser;
                  const online = other ? Boolean(presence?.[other.id]) : false;
                  const active = activeId === conversation.id;
                  const favorite = favoriteIds.has(conversation.id);

                  return (
                    <div
                      key={conversation.id}
                      className={`group relative flex min-w-0 items-center gap-1.5 border-b border-white/[0.035] px-2.5 py-1.5 transition-colors sm:gap-2 sm:px-3 ${
                        active ? 'bg-[#2a3942]' : 'hover:bg-[#202c33]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openConversation(conversation)}
                        className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 py-1 text-left sm:min-h-[72px] sm:gap-3.5"
                      >
                        <span className="relative shrink-0">
                          <Avatar
                            user={
                              conversation.type === 'group'
                                ? {
                                    display_name: conversation.displayName,
                                    avatar_url: conversation.avatar_url
                                  }
                                : other
                            }
                            size="lg"
                            online={online}
                          />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 items-center justify-between gap-2">
                            <span className="truncate text-[14px] font-semibold text-slate-100 sm:text-[15px]">
                              {conversation.displayName}
                            </span>
                            <span
                              className={`shrink-0 text-[10px] font-medium sm:text-[11px] ${
                                conversation.unread_count > 0
                                  ? 'text-emerald-400'
                                  : 'text-slate-500'
                              }`}
                            >
                              {formatTime(conversation.last_message_at)}
                            </span>
                          </span>
                          <span className="mt-1 flex min-w-0 items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-1 truncate text-xs text-slate-400 sm:text-[13px]">
                              {conversation.last_sender_id === user?.id && (
                                <span className="shrink-0 text-slate-500">Vous :</span>
                              )}
                              <span className="truncate">
                                {conversation.last_message ||
                                  (conversation.type === 'group'
                                    ? `${conversation.members?.length || 0} membres`
                                    : other?.about || 'Démarrer la discussion')}
                              </span>
                            </span>
                            {conversation.unread_count > 0 && (
                              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-extrabold text-white shadow-md shadow-emerald-500/20">
                                {conversation.unread_count > 99
                                  ? '99+'
                                  : conversation.unread_count}
                              </span>
                            )}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleFavorite(conversation.id)}
                        aria-label={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                        title={favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
                          favorite
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'text-slate-600 hover:bg-white/5 hover:text-emerald-400 md:opacity-0 md:group-hover:opacity-100'
                        }`}
                      >
                        <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* MOBILE BOTTOM NAVIGATION */}
          <nav className="z-20 grid shrink-0 grid-cols-5 border-t border-white/10 bg-[#111b21] px-1 pt-2 pb-[max(env(safe-area-inset-bottom),0.45rem)] lg:hidden">
            <button
              type="button"
              onClick={showChats}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${
                !quickPanel && filter === 'all'
                  ? 'text-emerald-400'
                  : 'text-slate-500'
              }`}
              aria-label="Discussions"
            >
              <span className="relative flex h-6 items-center justify-center">
                <MessagesSquare size={20} />
                {counts.unread > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[8px] font-bold text-white">
                    {counts.unread > 9 ? '9+' : counts.unread}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold">Chats</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickPanel('calls')}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${quickPanel === 'calls' ? 'text-emerald-400' : 'text-slate-500'}`}
              aria-label="Appels"
            >
              <Phone size={20} />
              <span className="text-[10px] font-semibold">Appels</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickPanel('status')}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${quickPanel === 'status' ? 'text-emerald-400' : 'text-slate-500'}`}
              aria-label="Statuts"
            >
              <CircleDot size={20} />
              <span className="text-[10px] font-semibold">Statuts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter('groups');
                setQuery('');
                setQuickPanel(null);
              }}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${!quickPanel && filter === 'groups' ? 'text-emerald-400' : 'text-slate-500'}`}
              aria-label="Groupes"
            >
              <Users size={20} />
              <span className="text-[10px] font-semibold">Groupes</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickPanel('assistant')}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition ${quickPanel === 'assistant' ? 'text-violet-400' : 'text-slate-500'}`}
              aria-label="Nova AI"
            >
              <Sparkles size={20} />
              <span className="text-[10px] font-semibold">Nova AI</span>
            </button>
          </nav>
        </div>
      </aside>

      {/* NEW CONVERSATION */}
      {showNew && (
        <NewConversationModal
          initialTab={newConversationTab}
          onClose={closeNewConversation}
          onCreate={onCreateConversation}
        />
      )}

      {/* PROFILE PHOTO MODAL */}
      {showProfile && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center overflow-y-auto bg-black/75 p-0 backdrop-blur-md sm:items-center sm:p-6"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setShowProfile(false);
          }}
        >
          <section className="my-auto flex max-h-[94dvh] w-full min-w-0 flex-col overflow-hidden rounded-t-[1.75rem] bg-[#111b21] text-slate-100 shadow-2xl ring-1 ring-white/10 sm:max-h-[calc(100dvh-3rem)] sm:max-w-xl sm:rounded-3xl">
            <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden" />
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#202c33] px-4 py-3.5 sm:px-6 sm:py-5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25">
                  <Camera size={18} strokeWidth={2.5} />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-extrabold tracking-tight text-white sm:text-lg">Mon profil</h2>
                  <p className="mt-0.5 text-[11px] text-slate-400 sm:text-xs">Gérez votre photo de profil.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowProfile(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white active:scale-95"
                title="Fermer"
                aria-label="Fermer"
              >
                <X size={20} />
              </button>
            </header>
            <div className="min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-6">
              <ProfilePhotoUploader
                currentUser={user}
                onUserUpdated={handleProfileUpdated}
              />
            </div>
          </section>
        </div>
      )}
    </>
  );
}
