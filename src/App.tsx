import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Popup, 
  useMap, 
  Polygon, 
  useMapEvents 
} from 'react-leaflet';
import L from 'leaflet';
import { 
  Search, 
  Sun, 
  Zap, 
  Leaf, 
  DollarSign, 
  Maximize2, 
  Trash2, 
  Info,
  ChevronRight,
  Loader2,
  MapPin,
  LogIn,
  LogOut,
  Save,
  History,
  User as UserIcon,
  Mail,
  Lock,
  X
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { fetchSolarPotential, geocodeAddress, searchLocations, LocationSuggestion } from './services/solarService';
import { SolarCalculationResult } from './types';

// Fix Leaflet icon issue
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Helper to calculate polygon area in square meters
function calculateArea(latlngs: L.LatLng[]) {
  if (latlngs.length < 3) return 0;
  // Simple approximation for small areas
  // For better accuracy, use a library like @turf/area
  // Here we use a basic spherical area calculation
  const radius = 6378137; // Earth radius in meters
  let area = 0;
  for (let i = 0; i < latlngs.length; i++) {
    const j = (i + 1) % latlngs.length;
    area += (latlngs[j].lng - latlngs[i].lng) * (2 + Math.sin(latlngs[i].lat * Math.PI / 180) + Math.sin(latlngs[j].lat * Math.PI / 180));
  }
  area = Math.abs(area * radius * radius * Math.PI / 360);
  return area;
}

function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, 18);
  }, [center, map]);
  return null;
}

function DrawingLayer({ 
  onAreaChange, 
  points, 
  setPoints 
}: { 
  onAreaChange: (area: number) => void;
  points: L.LatLng[];
  setPoints: React.Dispatch<React.SetStateAction<L.LatLng[]>>;
}) {
  useMapEvents({
    click(e) {
      const newPoints = [...points, e.latlng];
      setPoints(newPoints);
      const area = calculateArea(newPoints);
      onAreaChange(area);
    },
  });

  return (
    <>
      {points.map((point, i) => (
        <Marker key={i} position={point} icon={L.divIcon({ className: 'w-2 h-2 bg-amber-500 rounded-full border-2 border-white shadow-sm' })} />
      ))}
      {points.length >= 3 && (
        <Polygon 
          positions={points} 
          pathOptions={{ 
            color: '#f59e0b', 
            fillColor: '#f59e0b', 
            fillOpacity: 0.3,
            weight: 2
          }} 
        />
      )}
    </>
  );
}

interface User {
  id: string;
  email: string;
  name: string;
  picture: string;
}

interface Project {
  id: number;
  name: string;
  address: string;
  lat: number;
  lon: number;
  area: number;
  points: string;
  annual_production: number;
  monetary_savings: number;
  created_at: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' });
  const [authError, setAuthError] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [showProjects, setShowProjects] = useState(false);
  const [address, setAddress] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [center, setCenter] = useState<[number, number]>([-23.5505, -46.6333]); // Default to São Paulo
  const [points, setPoints] = useState<L.LatLng[]>([]);
  const [area, setArea] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SolarCalculationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showSuggestions) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showSuggestions]);

  useEffect(() => {
    fetchUser();
  }, []);

  useEffect(() => {
    if (user) fetchProjects();
  }, [user]);

  const fetchUser = async () => {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      setUser(data.user);
    } catch (err) {
      console.error("Fetch user error", err);
    }
  };

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects');
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error("Fetch projects error", err);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      const res = await fetch('/api/auth/url');
      const { url } = await res.json();
      const authWindow = window.open(url, 'google_auth', 'width=600,height=700');
      
      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
          fetchUser();
          setShowLoginModal(false);
          window.removeEventListener('message', handleMessage);
        }
      };
      window.addEventListener('message', handleMessage);
    } catch (err) {
      console.error("Login error", err);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = isRegistering ? '/api/auth/register' : '/api/auth/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm),
      });
      const data = await res.json();
      if (res.ok) {
        fetchUser();
        setShowLoginModal(false);
        setAuthForm({ email: '', password: '', name: '' });
      } else {
        setAuthError(data.error || 'Authentication failed');
      }
    } catch (err) {
      setAuthError('Connection error');
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setProjects([]);
    setShowProjects(false);
  };

  const handleSaveProject = async () => {
    if (!user || !result) return;
    const name = prompt("Enter a name for this project:", `Project at ${address.split(',')[0]}`);
    if (!name) return;

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          address,
          lat: center[0],
          lon: center[1],
          area: result.area,
          points: points,
          annual_production: result.annualProduction,
          monetary_savings: result.monetarySavings
        })
      });
      if (res.ok) {
        fetchProjects();
        alert("Project saved successfully!");
      }
    } catch (err) {
      console.error("Save project error", err);
    }
  };

  const loadProject = (project: Project) => {
    setCenter([project.lat, project.lon]);
    setAddress(project.address);
    const parsedPoints = JSON.parse(project.points).map((p: any) => new L.LatLng(p.lat, p.lng));
    setPoints(parsedPoints);
    setArea(project.area);
    setResult({
      annualProduction: project.annual_production,
      monetarySavings: project.monetary_savings,
      area: project.area,
      monthlyData: [], // We don't save monthly data to keep DB small, user can re-calculate
      estimatedCapacity: project.area / 6,
      co2Saved: project.annual_production * 0.4
    });
    setShowProjects(false);
  };

  const deleteProject = async (id: number) => {
    if (!confirm("Are you sure you want to delete this project?")) return;
    await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    fetchProjects();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setAddress(value);

    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (value.length >= 3) {
      searchTimeout.current = setTimeout(async () => {
        const results = await searchLocations(value);
        setSuggestions(results);
        setShowSuggestions(true);
      }, 500);
    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  const handleSelectSuggestion = (suggestion: LocationSuggestion) => {
    setAddress(suggestion.display_name);
    setCenter([suggestion.lat, suggestion.lon]);
    setSuggestions([]);
    setShowSuggestions(false);
    setPoints([]);
    setArea(0);
    setResult(null);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!address) return;
    setLoading(true);
    setError(null);
    setShowSuggestions(false);
    const coords = await geocodeAddress(address);
    if (coords) {
      setCenter([coords.lat, coords.lon]);
      setPoints([]);
      setArea(0);
      setResult(null);
    } else {
      setError("Address not found. Please try a more specific location.");
    }
    setLoading(false);
  };

  const calculatePotential = async () => {
    if (area <= 0) return;
    setLoading(true);
    setError(null);
    try {
      // Estimate peak power: 1 kWp per 6m2
      const estimatedKWp = area / 6;
      const data = await fetchSolarPotential(center[0], center[1], estimatedKWp);
      setResult({ ...data, area });
    } catch (err) {
      setError("Failed to fetch solar data. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const clearSelection = () => {
    setPoints([]);
    setArea(0);
    setResult(null);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50">
      {/* Sidebar / Controls */}
      <div className="w-full lg:w-96 bg-white border-r border-slate-200 p-6 flex flex-col gap-6 overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-amber-500 rounded-lg">
              <Sun className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Solar Potential</h1>
          </div>
          {user ? (
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setShowProjects(!showProjects)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors relative"
                title="Project History"
              >
                <History className="w-5 h-5" />
                {projects.length > 0 && (
                  <span className="absolute top-1 right-1 w-2 h-2 bg-amber-500 rounded-full border border-white"></span>
                )}
              </button>
              <div className="group relative">
                <img src={user.picture} alt={user.name} className="w-8 h-8 rounded-full border border-slate-200 cursor-pointer" />
                <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-all z-50 p-2">
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{user.name}</p>
                    <p className="text-[10px] text-slate-500 truncate">{user.email}</p>
                  </div>
                  <button 
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button 
              onClick={() => setShowLoginModal(true)}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              Login
            </button>
          )}
        </div>

        <form onSubmit={handleSearch} className="space-y-2">
          <label className="data-label">Location Search</label>
          <div className="relative">
            <input
              type="text"
              value={address}
              onChange={handleInputChange}
              onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
              placeholder="Enter address, CEP or place..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all outline-none"
            />
            <Search className="absolute left-3 top-2.5 text-slate-400 w-5 h-5" />
            
            <AnimatePresence>
              {showSuggestions && suggestions.length > 0 && (
                <motion.ul
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-y-auto"
                >
                  {suggestions.map((suggestion, index) => (
                    <li
                      key={index}
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="px-4 py-2 hover:bg-slate-50 cursor-pointer text-sm border-b border-slate-100 last:border-none flex items-start gap-2"
                    >
                      <MapPin className="w-4 h-4 mt-0.5 text-slate-400 flex-shrink-0" />
                      <span className="text-slate-700 leading-tight">{suggestion.display_name}</span>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 text-white py-2 rounded-lg font-medium hover:bg-slate-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="animate-spin w-4 h-4" /> : <MapPin className="w-4 h-4" />}
            Locate Area
          </button>
        </form>

        <div className="space-y-4">
          <div className="p-4 bg-amber-50 rounded-xl border border-amber-100">
            <div className="flex items-start gap-3">
              <Info className="text-amber-600 w-5 h-5 mt-0.5 flex-shrink-0" />
              <p className="text-sm text-amber-800 leading-relaxed">
                Click on the map to define the corners of your roof or terrain. 
                The system will automatically calculate the area and potential.
              </p>
            </div>
          </div>

          <div className="dashboard-card bg-slate-900 text-white border-none">
            <div className="data-label text-slate-400">Selected Area</div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-mono font-bold">{area.toFixed(1)}</span>
              <span className="text-slate-400">m²</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={calculatePotential}
              disabled={area < 1 || loading}
              className="flex-1 bg-amber-500 text-white py-3 rounded-xl font-bold hover:bg-amber-600 transition-all shadow-lg shadow-amber-200 disabled:opacity-50 disabled:shadow-none flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="animate-spin w-5 h-5" /> : <Zap className="w-5 h-5" />}
              Calculate
            </button>
            {result && user && (
              <button
                onClick={handleSaveProject}
                className="p-3 bg-emerald-100 text-emerald-600 rounded-xl hover:bg-emerald-200 transition-colors"
                title="Save Project"
              >
                <Save className="w-6 h-6" />
              </button>
            )}
            <button
              onClick={clearSelection}
              className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition-colors"
              title="Clear Selection"
            >
              <Trash2 className="w-6 h-6" />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showProjects && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-3 overflow-hidden"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Saved Projects</h3>
                <button onClick={() => setShowProjects(false)} className="text-[10px] text-slate-400 hover:text-slate-600">Close</button>
              </div>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {projects.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">No projects saved yet.</p>
                ) : (
                  projects.map(project => (
                    <div key={project.id} className="group p-3 bg-slate-50 border border-slate-100 rounded-xl hover:border-amber-200 hover:bg-amber-50 transition-all cursor-pointer relative">
                      <div onClick={() => loadProject(project)}>
                        <p className="text-sm font-bold text-slate-800 truncate pr-6">{project.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">{project.address}</p>
                        <div className="flex items-center gap-3 mt-2">
                          <span className="text-[10px] font-mono bg-white px-1.5 py-0.5 rounded border border-slate-100">{project.area.toFixed(0)}m²</span>
                          <span className="text-[10px] font-mono text-emerald-600">${project.monetary_savings.toFixed(0)}/y</span>
                        </div>
                      </div>
                      <button 
                        onClick={(e) => { e.stopPropagation(); deleteProject(project.id); }}
                        className="absolute top-2 right-2 p-1 text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm border border-red-100">
            {error}
          </div>
        )}

        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="space-y-4 pt-4 border-t border-slate-100"
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-white border border-slate-100 rounded-xl">
                  <div className="data-label">Capacity</div>
                  <div className="text-lg font-bold font-mono">{result.estimatedCapacity.toFixed(1)}<span className="text-xs ml-1 text-slate-400">kWp</span></div>
                </div>
                <div className="p-3 bg-white border border-slate-100 rounded-xl">
                  <div className="data-label">CO2 Saved</div>
                  <div className="text-lg font-bold font-mono text-emerald-600">{result.co2Saved.toFixed(0)}<span className="text-xs ml-1 text-slate-400">kg/y</span></div>
                </div>
              </div>

              <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-between">
                <div>
                  <div className="data-label text-emerald-700">Annual Savings</div>
                  <div className="text-2xl font-bold text-emerald-900 font-mono">${result.monetarySavings.toFixed(0)}</div>
                </div>
                <DollarSign className="text-emerald-500 w-8 h-8 opacity-50" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Content / Map & Charts */}
      <div className="flex-1 flex flex-col h-[600px] lg:h-screen">
        <div className="flex-1 relative">
          <MapContainer center={center} zoom={18} scrollWheelZoom={true} className="z-0">
            <TileLayer
              attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            <MapController center={center} />
            <DrawingLayer 
              onAreaChange={setArea} 
              points={points} 
              setPoints={setPoints} 
            />
          </MapContainer>
          
          <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
            <div className="bg-white/90 backdrop-blur p-2 rounded-lg shadow-md border border-slate-200 text-xs font-medium text-slate-600">
              Map View: Satellite (Esri)
            </div>
          </div>
        </div>

        <AnimatePresence>
          {result && (
            <motion.div 
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              className="bg-white border-t border-slate-200 p-6 overflow-hidden"
            >
              <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8">
                <div className="md:col-span-2">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <Zap className="text-amber-500 w-5 h-5" />
                      Monthly Energy Production
                    </h3>
                    <div className="text-xs text-slate-400 font-mono">VALUES IN KWH</div>
                  </div>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={result.monthlyData}>
                        <defs>
                          <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="month" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fill: '#94a3b8' }} 
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fontSize: 10, fill: '#94a3b8' }} 
                        />
                        <Tooltip 
                          contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        />
                        <Area 
                          type="monotone" 
                          dataKey="production" 
                          stroke="#f59e0b" 
                          strokeWidth={2}
                          fillOpacity={1} 
                          fill="url(#colorProd)" 
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="flex flex-col justify-center gap-6">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="data-label mb-1">Total Annual Production</div>
                    <div className="text-4xl font-bold font-mono text-slate-900">
                      {result.annualProduction.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      <span className="text-sm ml-2 text-slate-400">kWh/year</span>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-500 flex items-center gap-2">
                        <Leaf className="w-4 h-4 text-emerald-500" />
                        Trees Equivalent
                      </span>
                      <span className="font-bold text-slate-700">{(result.co2Saved / 20).toFixed(0)} trees</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-500 h-full w-3/4"></div>
                    </div>
                    <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
                      Based on 20kg CO2 absorption per tree/year
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {/* Login Modal */}
      <AnimatePresence>
        {showLoginModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowLoginModal(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-black border border-white/10 rounded-[32px] shadow-2xl overflow-hidden"
            >
              <div className="p-10">
                {/* Logo MEX Top Left */}
                <div className="absolute top-8 left-8">
                  <span className="text-white font-black text-2xl tracking-tighter">MEX</span>
                </div>

                <div className="flex justify-end mb-4">
                  <button 
                    onClick={() => setShowLoginModal(false)}
                    className="p-2 hover:bg-white/10 rounded-full transition-colors"
                  >
                    <X className="w-5 h-5 text-white/40" />
                  </button>
                </div>

                <div className="text-center mb-10">
                  <h2 className="text-3xl font-bold text-white tracking-tight">
                    {isRegistering ? 'Create account' : 'Log into your account'}
                  </h2>
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-4">
                  {isRegistering && (
                    <div className="space-y-1">
                      <div className="relative">
                        <UserIcon className="absolute left-4 top-3.5 w-5 h-5 text-white/30" />
                        <input
                          type="text"
                          required
                          value={authForm.name}
                          onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                          className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-full text-white outline-none focus:border-white/30 transition-all placeholder:text-white/20"
                          placeholder="Full name"
                        />
                      </div>
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="relative">
                      <Mail className="absolute left-4 top-3.5 w-5 h-5 text-white/30" />
                      <input
                        type="email"
                        required
                        value={authForm.email}
                        onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                        className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-full text-white outline-none focus:border-white/30 transition-all placeholder:text-white/20"
                        placeholder="Email address"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="relative">
                      <Lock className="absolute left-4 top-3.5 w-5 h-5 text-white/30" />
                      <input
                        type="password"
                        required
                        value={authForm.password}
                        onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                        className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-full text-white outline-none focus:border-white/30 transition-all placeholder:text-white/20"
                        placeholder="Password"
                      />
                    </div>
                  </div>

                  {authError && (
                    <p className="text-sm text-red-400 font-medium text-center">{authError}</p>
                  )}

                  <button
                    type="submit"
                    className="w-full py-4 bg-white text-black rounded-full font-bold hover:bg-white/90 transition-colors mt-2"
                  >
                    {isRegistering ? 'Sign up' : 'Sign in'}
                  </button>
                </form>

                <div className="relative my-10">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-white/10"></div>
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-black px-4 text-white/30 font-bold tracking-widest">Or</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <button
                    onClick={handleGoogleLogin}
                    className="w-full py-3.5 border border-white/10 rounded-full font-bold text-white hover:bg-white/5 transition-colors flex items-center justify-center gap-3"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81.38z"/>
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    Login with Google
                  </button>
                </div>

                <p className="mt-10 text-center text-sm text-white/40">
                  {isRegistering ? 'Already have an account?' : "Don't have an account?"}{' '}
                  <button
                    onClick={() => { setIsRegistering(!isRegistering); setAuthError(''); }}
                    className="text-white font-bold hover:underline"
                  >
                    {isRegistering ? 'Sign in' : 'Sign up'}
                  </button>
                </p>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
