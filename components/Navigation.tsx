'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BsHeart, BsHouseDoor, BsShop, BsPerson, BsFilter, BsSearch } from 'react-icons/bs';
import { FormEvent, useState, useEffect, Suspense, useRef } from 'react';
import { useFavorites } from '../context/FavoritesContext';
import GeolocationButton from './GeolocationButton';
import { useSearchSuggestions } from '../hooks/useSearchSuggestions';
import { useDebounce } from '../hooks/useDebounce';
import { 
  LogIn, 
  LayoutDashboard, 
  Heart, 
  History, 
  HelpCircle, 
  Bell, 
  BarChart2, 
  LogOut, 
  ChevronDown,
  Store
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import LoginModal from './LoginModal';
import { logoutEverywhereInThisBrowser } from '../lib/logout';

// Componente de Menú Desplegable de Usuario
const UserDropdown = ({ user, isAdmin, onSignOut }: { user: any, isAdmin: boolean, onSignOut: () => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Cierra el menú al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const menuItems = [
    ...(isAdmin ? [{ icon: LayoutDashboard, label: 'Panel de administración', href: '/admin', desc: 'Abre el panel administrativo', badge: 'Admin' }] : []),
    { icon: LayoutDashboard, label: 'Mis Negocios', href: '/mis-negocios', desc: 'Gestiona tus empresas' },
    { icon: Heart, label: 'Favoritos', href: '/favoritos', desc: 'Tus lugares guardados' },
    { icon: History, label: 'Historial', href: '/historial', desc: 'Visto recientemente' },
    { icon: Bell, label: 'Notificaciones', href: '/notificaciones', desc: 'Avisos importantes' },
    { icon: BarChart2, label: 'Métricas', href: '/metricas', desc: 'Rendimiento' },
    { icon: Store, label: 'Registrar Negocio', href: '/registro-negocio?mode=new', desc: 'Añade tu negocio' },
    { icon: HelpCircle, label: 'Ayuda y Soporte', href: '/ayuda', desc: 'Centro de ayuda' },
  ];

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Botón del Trigger (Avatar del Usuario) */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 p-1 pr-3 rounded-full border border-gray-200 hover:bg-gray-50 transition-all"
      >
        {user.photoURL ? (
          <img src={user.photoURL} alt="User" className="w-8 h-8 rounded-full object-cover" />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 text-sm font-bold text-white">
            {user.email?.[0].toUpperCase() || 'U'}
          </div>
        )}
        <span className="text-sm font-medium text-gray-700 hidden sm:block max-w-[100px] truncate">
          {user.displayName || 'Mi Cuenta'}
        </span>
        <ChevronDown className={`w-4 h-4 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Menú Desplegable */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
          {/* Header del Menú */}
          <div className="p-4 bg-gray-50 border-b border-gray-100">
            <p className="text-sm font-bold text-gray-900">{user.displayName || 'Usuario'}</p>
            <p className="text-xs text-gray-500 truncate">{user.email}</p>
          </div>

          {/* Opciones */}
          <div className="p-2">
            {menuItems.map((item, index) => (
              <Link 
                key={index} 
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="flex items-start gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <div className="p-2 bg-gray-100 rounded-md group-hover:bg-white group-hover:shadow-sm transition-all">
                  <item.icon className="h-4 w-4 text-gray-500 group-hover:text-orange-500" />
                </div>
                <div className="flex-1">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-semibold text-gray-800">{item.label}</span>
                    {'badge' in item ? (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">
                        {item.badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs text-gray-500">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>

          {/* Footer / Logout */}
          <div className="p-2 border-t border-gray-100 bg-gray-50">
            <button
              onClick={() => {
                setIsOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2 rounded-lg p-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 hover:text-orange-500"
            >
              <LogOut className="w-4 h-4" />
              Cerrar Sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

function NavigationContent() {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const { favorites } = useFavorites();
  const { user, isAdmin, serverSessionActive = true } = useAuth();
  const sessionUser = serverSessionActive ? user : null;
  const [searchTerm, setSearchTerm] = useState('');
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [categories, setCategories] = useState<string[]>([]);
  const [colonias, setColonias] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const isUserTypingRef = useRef(false);
  const { suggestions, isLoading: loadingSuggestions } = useSearchSuggestions(searchTerm, categories);
  const debouncedSearchTerm = useDebounce(searchTerm, 500);
  
  // Estado para controlar visibilidad del nav en scroll
  const [isVisible, setIsVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  
  // Determinar si mostrar el buscador basado en la ruta
  // Home uses its inline search panel; the directory uses the global search.
  const showSearch = pathname === '/negocios';
  const isDirectoryPaletteRoute = pathname === '/' || pathname === '/negocios';

  // Detectar scroll para ocultar/mostrar navegación
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      
      // Solo ocultar si se ha scrolleado más de 100px
      if (currentScrollY < 100) {
        setIsVisible(true);
      } else if (currentScrollY > lastScrollY) {
        // Scrolling down - ocultar
        setIsVisible(false);
      } else {
        // Scrolling up - mostrar
        setIsVisible(true);
      }
      
      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);

  // Funciones de autenticación
  const handleSignIn = () => {
    setShowLoginModal(true);
  };

  const handleSignOut = async () => {
    try {
      await logoutEverywhereInThisBrowser();
      router.push('/');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };
  
  // Sincronizar searchTerm con URL
  useEffect(() => {
    const q = params?.get('q') || '';
    setSearchTerm(q);
    isUserTypingRef.current = false;
  }, [params]);

  // Búsqueda instantánea con debounce
  useEffect(() => {
    if (!isUserTypingRef.current) return;
    if (!showSearch) return; // Solo en páginas con buscador
    
    const currentQuery = params?.get('q') || '';
    const trimmedTerm = debouncedSearchTerm.trim();
    
    if (trimmedTerm === currentQuery) {
      isUserTypingRef.current = false;
      return;
    }
    
    const nextParams = new URLSearchParams(params?.toString() ?? '');
    if (trimmedTerm) {
      nextParams.set('q', trimmedTerm);
      
      // Track search event
      import('../lib/telemetry').then(({ sendEvent }) => {
        sendEvent({
          event: 'search',
          searchQuery: trimmedTerm,
          page: 'negocios',
        });
      });
    } else {
      nextParams.delete('q');
    }
    nextParams.delete('p'); // Reset page
    
    const qs = nextParams.toString();
    const targetPath = pathname || '/negocios';
    router.replace(qs ? `${targetPath}?${qs}` : targetPath, { scroll: false });
    
    isUserTypingRef.current = false;
  }, [debouncedSearchTerm, pathname, params, router, showSearch]);

  // Cargar filtros cuando se abre el modal
  useEffect(() => {
    if (showFiltersModal && categories.length === 0) {
      fetch('/api/filters')
        .then(res => res.json())
        .then(data => {
          setCategories(data.categories || []);
          setColonias(data.colonias || []);
        })
        .catch(err => console.error('Error loading filters:', err));
    }
  }, [showFiltersModal, categories.length]);

  // Cerrar sugerencias al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  
  // Los espacios de administración usan navegación propia.
  if (pathname?.startsWith('/dashboard/')) {
    return null;
  }

  if (pathname?.startsWith('/admin')) {
    return null;
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nextParams = new URLSearchParams(params?.toString() ?? '');
    if (searchTerm.trim()) {
      nextParams.set('q', searchTerm.trim());
    } else {
      nextParams.delete('q');
    }
    nextParams.delete('p'); // Reset page
    const qs = nextParams.toString();
    const targetPath = pathname || '/negocios';
    router.push(qs ? `${targetPath}?${qs}` : targetPath);
  };
  
  // Contar filtros activos
  const activeFiltersCount = [
    params?.get('c'),
    params?.get('co'),
    params?.get('o') && params.get('o') !== 'destacado' ? params.get('o') : null
  ].filter(Boolean).length;

  return (
    <div className={isDirectoryPaletteRoute ? 'directory-palette' : undefined}>
      <nav className={`sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm transition-transform duration-300 ${isVisible ? 'translate-y-0' : '-translate-y-full'}`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-2">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group flex-shrink-0">
            <div className="relative h-10 w-10 sm:h-12 sm:w-12 transition-transform group-hover:scale-105" suppressHydrationWarning>
              <Image
                src="/images/logo.png"
                alt="YajaGon"
                fill
                sizes="48px"
                className="object-contain"
                priority
              />
            </div>
            <div className="hidden sm:block">
              <div className={`text-lg font-bold leading-tight ${isDirectoryPaletteRoute ? 'dir-brand-text' : 'text-orange-500'}`}>
                YajaGon
              </div>
              <div className="text-sm text-gray-500">
                Directorio de Negocios
              </div>
            </div>
          </Link>

          {/* Buscador (Solo Desktop) */}
          {showSearch && (
            <div className="hidden md:flex flex-1 max-w-2xl mx-4 relative">
              <form onSubmit={handleSearchSubmit} className="w-full">
                <div className={`relative flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 shadow-sm hover:shadow-md transition-shadow w-full ${isDirectoryPaletteRoute ? 'dir-search-control' : ''}`}>
                  <BsSearch className="text-gray-400 flex-shrink-0" />
                  <input
                    type="text"
                    placeholder="Buscar negocios..."
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setShowSuggestions(true);
                      isUserTypingRef.current = true;
                    }}
                    onFocus={() => setShowSuggestions(true)}
                    className="flex-1 bg-transparent text-sm text-gray-700 focus:outline-none min-w-0"
                    autoComplete="off"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        setShowSuggestions(false);
                        isUserTypingRef.current = true;
                      }}
                      className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </form>
              
              {/* Autocomplete dropdown desktop */}
              {showSuggestions && searchTerm.length >= 2 && suggestions.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-gray-200 rounded-2xl shadow-xl z-50 max-h-96 overflow-y-auto">
                  {suggestions.map((suggestion, idx) => (
                    <button
                      key={`desktop-${suggestion.type}-${suggestion.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setSearchTerm(suggestion.name);
                        setShowSuggestions(false);
                        const nextParams = new URLSearchParams(params?.toString() ?? '');
                        nextParams.set('q', suggestion.name);
                        nextParams.delete('p');
                        const targetPath = pathname || '/negocios';
                        router.push(`${targetPath}?${nextParams.toString()}`);
                      }}
                      className="w-full px-5 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl flex-shrink-0">
                          {suggestion.type === 'business' ? '🏪' : 
                           suggestion.type === 'category' ? '🏷️' :
                           suggestion.type === 'recent' ? '🕒' : '🔍'}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 truncate">{suggestion.name}</p>
                          {suggestion.category && (
                            <p className="text-sm text-gray-500 truncate">{suggestion.category}</p>
                          )}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Botón de Geolocalización (Solo Desktop) */}
          {showSearch && (
            <div className="hidden md:block flex-shrink-0">
              <GeolocationButton
                radiusKm={5}
                variant="compact"
                label=""
                className={isDirectoryPaletteRoute ? 'dir-location-control' : ''}
              />
            </div>
          )}

          {/* Botón de Filtros (Solo Desktop) */}
          {showSearch && (
            <button
              type="button"
              onClick={() => setShowFiltersModal(true)}
              className="hidden md:inline-flex relative items-center justify-center gap-2 rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition flex-shrink-0"
            >
              <BsFilter />
              <span className="hidden lg:inline">Filtros</span>
              {activeFiltersCount > 0 && (
                <span className={`absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold shadow-lg ${isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white'}`}>
                  {activeFiltersCount}
                </span>
              )}
            </button>
          )}

          {/* Desktop Navigation */}
          <div className={`hidden md:flex items-center gap-1 ${showSearch ? '' : 'flex-1 justify-end'}`}>
            <Link
              href="/"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                pathname === '/'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                  : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
              }`}
            >
              <BsHouseDoor className="inline mr-2" />
              Inicio
            </Link>
            <Link
              href="/negocios"
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                pathname === '/negocios'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                  : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
              }`}
            >
              <BsShop className="inline mr-2" />
              Negocios
            </Link>
            <Link
              href="/favoritos"
              className={`hidden md:flex items-center px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                pathname === '/favoritos'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                  : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
              }`}
            >
              <BsHeart className="inline mr-2" />
              Favoritos
            </Link>
            
            {/* CTA Registrar Negocio - Solo Desktop */}
            <Link
              href="/registro-negocio"
              className={`hidden md:flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-semibold transition-all ${isDirectoryPaletteRoute ? 'dir-secondary-control' : 'text-gray-700 hover:border-orange-500 hover:text-orange-500'}`}
            >
              <BsShop className="w-4 h-4" />
              Registrar Negocio
            </Link>
            
            {/* Área de Usuario/Login */}
            {sessionUser ? (
              <UserDropdown user={sessionUser} isAdmin={isAdmin} onSignOut={handleSignOut} />
            ) : (
              <button
                onClick={handleSignIn}
                className={`ml-2 flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold shadow-sm transition hover:shadow-md ${isDirectoryPaletteRoute ? 'dir-secondary-action' : 'bg-orange-500 text-white hover:bg-orange-600'}`}
              >
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">Iniciar Sesión</span>
                <span className="sm:hidden">Entrar</span>
              </button>
            )}
          </div>

          {/* Mobile Navigation - Solo buscador */}
          {showSearch && (
            <div className="flex md:hidden items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-0" ref={searchRef}>
                <form onSubmit={handleSearchSubmit}>
                  <div className={`relative flex items-center gap-2 rounded-full border border-gray-300 bg-white px-3 py-2 shadow-sm ${isDirectoryPaletteRoute ? 'dir-search-control' : ''}`}>
                    <BsSearch className="text-gray-400 flex-shrink-0 text-sm" />
                    <input
                      type="text"
                      placeholder="Buscar..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setShowSuggestions(true);
                        isUserTypingRef.current = true;
                      }}
                      onFocus={() => setShowSuggestions(true)}
                      className="flex-1 bg-transparent text-sm text-gray-700 focus:outline-none min-w-0"
                      autoComplete="off"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          setShowSuggestions(false);
                          isUserTypingRef.current = true;
                        }}
                        className="text-gray-400 hover:text-gray-600 flex-shrink-0 text-lg"
                      >
                        ×
                      </button>
                    )}
                  </div>
                </form>
                
                {/* Autocomplete dropdown */}
                {showSuggestions && searchTerm.length >= 2 && suggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-200 rounded-2xl shadow-lg z-50 max-h-64 overflow-y-auto">
                    {suggestions.map((suggestion, idx) => (
                      <button
                        key={`${suggestion.type}-${suggestion.name}-${idx}`}
                        type="button"
                        onClick={() => {
                          setSearchTerm(suggestion.name);
                          setShowSuggestions(false);
                          const nextParams = new URLSearchParams(params?.toString() ?? '');
                          nextParams.set('q', suggestion.name);
                          nextParams.delete('p');
                          const targetPath = pathname || '/negocios';
                          router.push(`${targetPath}?${nextParams.toString()}`);
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xl flex-shrink-0">
                            {suggestion.type === 'business' ? '🏪' : 
                             suggestion.type === 'category' ? '🏷️' :
                             suggestion.type === 'recent' ? '🕒' : '🔍'}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-gray-900 truncate">{suggestion.name}</p>
                            {suggestion.category && (
                              <p className="text-xs text-gray-500 truncate">{suggestion.category}</p>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Mobile Search Bar con filtros */}
        {showSearch && (
          <div className={`px-4 pt-2 md:hidden ${pathname?.startsWith('/negocios') ? 'pb-3' : 'pb-0'}`}>
            
            {/* Filtros rápidos tipo chips - Solo en /negocios */}
            {pathname?.startsWith('/negocios') && (
              <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setShowFiltersModal(true)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border flex-shrink-0 transition-all ${
                    activeFiltersCount > 0
                      ? 'dir-filter-active'
                      : 'dir-secondary-control'
                  }`}
                >
                  <BsFilter className="text-sm" />
                  Filtros
                  {activeFiltersCount > 0 && (
                  <span className={`dir-filter-count rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold ${isDirectoryPaletteRoute ? '' : 'text-orange-500'}`}>
                      {activeFiltersCount}
                    </span>
                  )}
                </button>
                
                {/* Abierto ahora */}
                <button
                  type="button"
                  onClick={() => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    const current = nextParams.get('quickFilter');
                    if (current === 'open') {
                      nextParams.delete('quickFilter');
                    } else {
                      nextParams.set('quickFilter', 'open');
                    }
                    nextParams.delete('p');
                    const targetPath = pathname || '/negocios';
                    router.push(`${targetPath}?${nextParams.toString()}`);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0 transition-all ${
                    params?.get('quickFilter') === 'open'
                      ? 'dir-open-active'
                      : 'dir-secondary-control'
                  }`}
                >
                  {params?.get('quickFilter') === 'open' && <span className="text-white font-bold">✓</span>}
                  ⏰ Abierto ahora
                </button>
                
                {/* Mejor valorados */}
                <button
                  type="button"
                  onClick={() => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    const current = nextParams.get('quickFilter');
                    if (current === 'topRated') {
                      nextParams.delete('quickFilter');
                    } else {
                      nextParams.set('quickFilter', 'topRated');
                    }
                    nextParams.delete('p');
                    const targetPath = pathname || '/negocios';
                    router.push(`${targetPath}?${nextParams.toString()}`);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0 transition-all ${
                    params?.get('quickFilter') === 'topRated'
                      ? 'dir-filter-active'
                      : 'dir-secondary-control'
                  }`}
                >
                  {params?.get('quickFilter') === 'topRated' && <span className="text-white font-bold">✓</span>}
                  ⭐ Mejor valorados
                </button>
                
                {/* Delivery */}
                <button
                  type="button"
                  onClick={() => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    const current = nextParams.get('quickFilter');
                    if (current === 'delivery') {
                      nextParams.delete('quickFilter');
                    } else {
                      nextParams.set('quickFilter', 'delivery');
                    }
                    nextParams.delete('p');
                    const targetPath = pathname || '/negocios';
                    router.push(`${targetPath}?${nextParams.toString()}`);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0 transition-all ${
                    params?.get('quickFilter') === 'delivery'
                      ? 'dir-filter-active'
                      : 'dir-secondary-control'
                  }`}
                >
                  {params?.get('quickFilter') === 'delivery' && <span className="text-white font-bold">✓</span>}
                  🚚 Delivery
                </button>
                
                {/* Nuevos */}
                <button
                  type="button"
                  onClick={() => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    const current = nextParams.get('quickFilter');
                    if (current === 'new') {
                      nextParams.delete('quickFilter');
                    } else {
                      nextParams.set('quickFilter', 'new');
                    }
                    nextParams.delete('p');
                    const targetPath = pathname || '/negocios';
                    router.push(`${targetPath}?${nextParams.toString()}`);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap flex-shrink-0 transition-all ${
                    params?.get('quickFilter') === 'new'
                      ? 'dir-filter-active'
                      : 'dir-secondary-control'
                  }`}
                >
                  {params?.get('quickFilter') === 'new' && <span className="text-white font-bold">✓</span>}
                  🆕 Nuevos
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      </nav>

      {/* Mobile Bottom Nav - FUERA DEL NAV */}
      <div 
        className="md:hidden w-full border-t border-gray-200"
        style={{
          position: 'fixed',
          top: 'auto',
          bottom: '0px',
          left: '0px',
          right: '0px',
          zIndex: 50,
          backgroundColor: 'white',
          transform: isVisible ? 'translateY(0)' : 'translateY(100%)',
          transition: 'transform 0.3s ease-in-out',
          willChange: 'transform'
        }}
      >
        <div className="grid grid-cols-4 gap-1 px-2 py-2">
          <Link
            href="/"
            className={`flex flex-col items-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
              pathname === '/'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
            }`}
          >
            <BsHouseDoor className="text-xl" />
            <span>Inicio</span>
          </Link>
          <Link
            href="/negocios"
            className={`flex flex-col items-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
              pathname === '/negocios'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
            }`}
          >
            <BsShop className="text-xl" />
            <span>Negocios</span>
          </Link>
          <Link
            href="/favoritos"
            className={`flex flex-col items-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
              pathname === '/favoritos'
                ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
            }`}
          >
            <BsHeart className="text-xl" />
            <span>Favoritos</span>
          </Link>
          
          {/* Botón de Perfil/Login en bottom nav */}
          {sessionUser ? (
            <button
              onClick={() => setShowProfileModal(true)}
              className={`flex flex-col items-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
                showProfileModal
                  ? (isDirectoryPaletteRoute ? 'dir-nav-current' : 'bg-orange-500 text-white')
                  : (isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100 hover:text-orange-500')
              }`}
            >
              <BsPerson className="text-xl" />
              <span>Perfil</span>
            </button>
          ) : (
            <button
              onClick={handleSignIn}
              className={`flex flex-col items-center gap-1 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${isDirectoryPaletteRoute ? 'dir-brand-link' : 'text-gray-600 hover:bg-gray-100'}`}
            >
              <BsPerson className="text-xl" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>

      {/* Modal de Perfil Móvil */}
      {showProfileModal && sessionUser && (
        <div 
          className="fixed inset-0 z-50 flex items-end bg-black/50 md:hidden" 
          onClick={() => setShowProfileModal(false)}
        >
          <div 
            className="bg-white rounded-t-3xl w-full max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-300" 
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header del Modal */}
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 rounded-t-3xl">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-gray-900">Mi Cuenta</h2>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="text-gray-400 hover:text-gray-600 text-2xl w-8 h-8 flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
              
              {/* Info del Usuario */}
              <div className="flex items-center gap-3 py-3">
                {sessionUser.photoURL ? (
                  <img src={sessionUser.photoURL} alt="User" className="w-14 h-14 rounded-full object-cover border-2 border-gray-100" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-500 text-xl font-bold text-white">
                    {sessionUser.email?.[0].toUpperCase() || 'U'}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold text-gray-900 truncate">{sessionUser.displayName || 'Usuario'}</p>
                  <p className="text-sm text-gray-500 truncate">{sessionUser.email}</p>
                </div>
              </div>
            </div>

            {/* Opciones del Menú */}
            <div className="p-4">
              {isAdmin ? (
                <Link
                  href="/admin"
                  onClick={() => setShowProfileModal(false)}
                  className="flex items-center gap-4 rounded-xl p-4 transition-colors hover:bg-violet-50 active:bg-violet-100"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
                    <LayoutDashboard className="h-6 w-6 text-violet-700" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-base font-semibold text-gray-900">Panel de administración</p>
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700">Admin</span>
                    </div>
                    <p className="text-xs text-gray-500">Revisa solicitudes nuevas</p>
                  </div>
                </Link>
              ) : null}

              <Link 
                href="/mis-negocios"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50">
                  <LayoutDashboard className="h-6 w-6 text-orange-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Mis Negocios</p>
                  <p className="text-xs text-gray-500">Gestiona tus empresas</p>
                </div>
              </Link>

              <Link 
                href="/favoritos"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                  <Heart className="h-6 w-6 text-gray-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Favoritos</p>
                  <p className="text-xs text-gray-500">Tus lugares guardados</p>
                </div>
              </Link>

              <Link 
                href="/historial"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                  <History className="h-6 w-6 text-gray-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Historial</p>
                  <p className="text-xs text-gray-500">Visto recientemente</p>
                </div>
              </Link>

              <Link 
                href="/notificaciones"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                  <Bell className="h-6 w-6 text-gray-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Notificaciones</p>
                  <p className="text-xs text-gray-500">Avisos importantes</p>
                </div>
              </Link>

              <Link 
                href="/metricas"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50">
                  <BarChart2 className="h-6 w-6 text-orange-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Métricas</p>
                  <p className="text-xs text-gray-500">Rendimiento</p>
                </div>
              </Link>

              <Link 
                href="/registro-negocio"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50">
                  <Store className="h-6 w-6 text-orange-500" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Registrar Negocio</p>
                  <p className="text-xs text-gray-500">Añade tu negocio</p>
                </div>
              </Link>

              <Link 
                href="/ayuda"
                onClick={() => setShowProfileModal(false)}
                className="flex items-center gap-4 p-4 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors"
              >
                <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center">
                  <HelpCircle className="w-6 h-6 text-gray-600" />
                </div>
                <div className="flex-1">
                  <p className="text-base font-semibold text-gray-900">Ayuda y Soporte</p>
                  <p className="text-xs text-gray-500">Centro de ayuda</p>
                </div>
              </Link>

              {/* Cerrar Sesión */}
              <div className="mt-4 pt-4 border-t border-gray-100">
                <button
                  onClick={() => {
                    setShowProfileModal(false);
                    handleSignOut();
                  }}
                  className="flex w-full items-center gap-4 rounded-xl p-4 transition-colors hover:bg-gray-50 active:bg-gray-100"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                    <LogOut className="h-6 w-6 text-gray-500" />
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-base font-semibold text-gray-900">Cerrar Sesión</p>
                    <p className="text-xs text-gray-500">Salir de tu cuenta</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Filtros */}
      {showFiltersModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50" onClick={() => setShowFiltersModal(false)}>
          <div className="bg-white rounded-t-2xl md:rounded-2xl w-full md:max-w-lg max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
              <h2 className="text-xl font-bold text-gray-900">Filtros</h2>
              <button
                type="button"
                onClick={() => setShowFiltersModal(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Categoría
                </label>
                <select
                  value={params?.get('c') || ''}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    if (e.target.value) {
                      nextParams.set('c', e.target.value);
                    } else {
                      nextParams.delete('c');
                    }
                    nextParams.delete('p');
                    router.push(`${pathname}?${nextParams.toString()}`);
                  }}
                  className="dir-filter-input w-full rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  <option value="">Todas las categorías</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Colonia
                </label>
                <select
                  value={params?.get('co') || ''}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    if (e.target.value) {
                      nextParams.set('co', e.target.value);
                    } else {
                      nextParams.delete('co');
                    }
                    nextParams.delete('p');
                    router.push(`${pathname}?${nextParams.toString()}`);
                  }}
                  className="dir-filter-input w-full rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  <option value="">Todas las colonias</option>
                  {colonias.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Ordenar por
                </label>
                <select
                  value={params?.get('o') || 'destacado'}
                  onChange={(e) => {
                    const nextParams = new URLSearchParams(params?.toString() ?? '');
                    if (e.target.value && e.target.value !== 'destacado') {
                      nextParams.set('o', e.target.value);
                    } else {
                      nextParams.delete('o');
                    }
                    nextParams.delete('p');
                    router.push(`${pathname}?${nextParams.toString()}`);
                  }}
                  className="dir-filter-input w-full rounded-lg border border-gray-300 px-4 py-2 text-sm"
                >
                  <option value="destacado">Destacados</option>
                  <option value="rating">Mejor valorados</option>
                  <option value="name">Nombre (A-Z)</option>
                  <option value="recent">Más recientes</option>
                </select>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    router.push(pathname || '/');
                    setShowFiltersModal(false);
                  }}
                  className="dir-secondary-control flex-1 rounded-lg border px-4 py-2 font-semibold transition"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={() => setShowFiltersModal(false)}
                  className="dir-filter-active flex-1 rounded-lg px-4 py-2 font-semibold transition"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Login Modal */}
      <LoginModal 
        isOpen={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        onSuccess={() => {
          setShowLoginModal(false);
        }}
      />
    </div>
  );
}

export default function Navigation() {
  return (
    <Suspense fallback={
      <nav className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link href="/" className="flex items-center gap-3">
              <div className="relative h-10 w-10 sm:h-12 sm:w-12">
                <Image
                  src="/images/logo.png"
                  alt="YajaGon"
                  fill
                  className="object-contain"
                  priority
                />
              </div>
            </Link>
          </div>
        </div>
      </nav>
    }>
      <NavigationContent />
    </Suspense>
  );
}

