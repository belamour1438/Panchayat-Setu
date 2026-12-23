import { useEffect, useState } from 'react';

const API = 'http://localhost:5000/api';
const LBL = { new: 'New', prog: 'In progress', esc: 'Escalated to Block', res: 'Resolved' };
const PCL = { new: 'p-new', prog: 'p-prog', esc: 'p-esc', res: 'p-res' };

const UNITS = [
  'Pilot Gram Panchayat (Ward 7)',
  'Pilot Municipal Ward',
  'Sample GP North',
  'Sample GP East',
  'Sample GP South',
];

export default function App() {
  // Auth state: null | { role: 'office' | 'block', unit: string, name: string }
  const [user, setUser] = useState(null);

  // Login form state
  const [role, setRole] = useState('office');
  const [unit, setUnit] = useState(UNITS[0]);
  const [officerId, setOfficerId] = useState('');
  const [password, setPassword] = useState('');

  // Office sub-tabs
  const [officeTab, setOfficeTab] = useState('inbox'); // 'inbox' | 'schemes' | 'works'
  const [filter, setFilter] = useState('all');
  const [complaints, setComplaints] = useState([]);
  const [works, setWorks] = useState([]);
  const [selected, setSelected] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [blockData, setBlockData] = useState({ openCount: 0, escalated: [], byCategory: [] });
  const [schemes, setSchemes] = useState([]);
  const [newScheme, setNewScheme] = useState({
    name: '',
    audience: 'Everyone in the Panchayat',
    description_en: '',
    who_can_apply: '',
    benefit: '',
  });
  const [toast, setToast] = useState('');

  async function loadAll() {
    try {
      const [cRes, bRes, sRes, wRes] = await Promise.all([
        fetch(`${API}/office/complaints`),
        fetch(`${API}/block/dashboard`),
        fetch(`${API}/schemes`),
        fetch(`${API}/works`),
      ]);
      const cData = await cRes.json();
      setComplaints(cData);
      setBlockData(await bRes.json());
      setSchemes(await sRes.json());
      setWorks(await wRes.json());
      if (!selected && cData.length > 0) setSelected(cData[0].code);
    } catch {
      setToast('Could not connect to backend. Make sure node index.js is running on port 5000.');
    }
  }

  useEffect(() => {
    if (user) loadAll();
  }, [user]);

  function handleLogin(e) {
    e.preventDefault();
    setToast('');
    setUser({
      role,
      unit: role === 'block' ? 'Block Headquarters' : unit,
      name: officerId.trim() || (role === 'block' ? 'Block Officer' : 'Panchayat Secretary'),
    });
  }

  async function updateComplaint(code, status, message) {
    await fetch(`${API}/office/complaints/${code}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, message }),
    });
    setReplyText('');
    setToast(`Updated ${code}`);
    loadAll();
  }

  async function postScheme(e) {
    e.preventDefault();
    if (!newScheme.name || !newScheme.description_en) return;

    const translations = {};
    for (const lang of ['hi', 'bn', 'ne']) {
      const tr = await fetch(`${API}/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: newScheme.description_en, targetLang: lang }),
      }).then((r) => r.json());
      translations[lang] = tr.translatedText || newScheme.description_en;
    }

    await fetch(`${API}/schemes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newScheme, translations }),
    });

    setNewScheme({
      name: '',
      audience: 'Everyone in the Panchayat',
      description_en: '',
      who_can_apply: '',
      benefit: '',
    });
    setToast('Scheme published & translated via Bhashini API.');
    loadAll();
  }

  // ==================== 1. LOGIN PAGE ====================
  if (!user) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg)', display: 'flex', flexDirection: 'column' }}>
        <header className="ps-header">
          <div className="wrap ps-top">
            <div className="brand">
              <div className="mark">
                <svg viewBox="0 0 24 24">
                  <path d="M2 17h20M4 17v-4a8 8 0 0 1 16 0v4M8 17v-5M12 17V9M16 17v-5" />
                </svg>
              </div>
              <div>
                <b>Panchayat Setu</b>
                <small>Official Web Portal · Officers & Block Administration</small>
              </div>
            </div>
            <div className="mode"><i /><span>Citizens use the mobile app</span></div>
          </div>
        </header>

        <main className="wrap" style={{ flex: 1, display: 'grid', placeItems: 'center', paddingBlock: 48 }}>
          <div className="panel" style={{ width: '100%', maxWidth: 440, borderTop: '2px solid var(--ink)', paddingTop: 24 }}>
            <h1 style={{ fontSize: 32, marginBottom: 8 }}>Officer sign in</h1>
            <p className="note" style={{ marginTop: 0, marginBottom: 24 }}>
              Sign in to manage schemes, public works, and anonymous complaints.
            </p>

            <form className="form" style={{ padding: 0 }} onSubmit={handleLogin}>
              {/* Role selector */}
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Select your role</div>
                <div className="chips" style={{ gap: 20, borderBottom: '1px solid var(--line)', paddingBottom: 4 }}>
                  <button
                    type="button"
                    className={`chip ${role === 'office' ? 'on' : ''}`}
                    onClick={() => setRole('office')}
                  >
                    Panchayat / Municipality
                  </button>
                  <button
                    type="button"
                    className={`chip ${role === 'block' ? 'on' : ''}`}
                    onClick={() => setRole('block')}
                  >
                    Block officer
                  </button>
                </div>
              </div>

              {/* Unit dropdown — shown only for Gram Panchayat / Municipality */}
              {role === 'office' && (
                <label>
                  Gram Panchayat / Municipality
                  <select className="field" value={unit} onChange={(e) => setUnit(e.target.value)}>
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                Officer ID / Email
                <input
                  className="field"
                  placeholder={role === 'block' ? 'e.g. bdo.kalimpong' : 'e.g. secretary.ward7'}
                  value={officerId}
                  onChange={(e) => setOfficerId(e.target.value)}
                />
              </label>

              <label>
                Password
                <input
                  className="field"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>

              <div style={{ marginTop: 8 }}>
                <button className="btn blue" type="submit" style={{ width: '100%' }}>
                  Sign in to {role === 'block' ? 'Block dashboard' : 'Office portal'}
                </button>
              </div>
              <p className="note" style={{ margin: 0 }}>
                Demo mode: leave ID/password blank or type anything to sign in.
              </p>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ==================== 2. LOGGED-IN PORTAL ====================
  const visibleComplaints = complaints.filter((c) => {
    if (filter === 'all') return true;
    if (filter === 'open') return c.status === 'new' || c.status === 'prog';
    return c.status === filter;
  });

  const activeComplaint = complaints.find((c) => c.code === selected) || visibleComplaints[0];
  const openCount = complaints.filter((c) => c.status !== 'res').length;
  const escCount = blockData.escalated?.length || 0;
  const maxCat = Math.max(1, ...(blockData.byCategory || []).map((r) => Number(r.count)));

  return (
    <div>
      <header className="ps-header">
        <div className="wrap ps-top">
          <div className="brand">
            <div className="mark">
              <svg viewBox="0 0 24 24">
                <path d="M2 17h20M4 17v-4a8 8 0 0 1 16 0v4M8 17v-5M12 17V9M16 17v-5" />
              </svg>
            </div>
            <div>
              <b>Panchayat Setu</b>
              <small>{user.role === 'block' ? 'Block Administration' : user.unit} · {user.name}</small>
            </div>
          </div>
          <button
            className="btn sm"
            style={{ background: 'transparent', color: '#C9CAD0', border: '1px solid #3A3D46', minHeight: 36 }}
            onClick={() => { setUser(null); setToast(''); }}
          >
            Sign out
          </button>
        </div>

        {/* Navigation strictly depends on role */}
        {user.role === 'office' && (
          <div className="wrap">
            <nav className="tabs">
              <button className={officeTab === 'inbox' ? 'on' : ''} onClick={() => setOfficeTab('inbox')}>
                Complaints {openCount > 0 && <em>{openCount}</em>}
              </button>
              <button className={officeTab === 'schemes' ? 'on' : ''} onClick={() => setOfficeTab('schemes')}>
                Schemes & notices
              </button>
              <button className={officeTab === 'works' ? 'on' : ''} onClick={() => setOfficeTab('works')}>
                Works
              </button>
            </nav>
          </div>
        )}
      </header>

      <main className="wrap ps-main">
        {toast && <div className="ftoast">{toast}</div>}

        {/* ---------- PANCHAYAT / MUNICIPAL OFFICER PAGES ---------- */}
        {user.role === 'office' && officeTab === 'inbox' && (
          <section>
            <div className="lede">
              <div>
                <h1>Complaint inbox</h1>
                <p>{user.unit}. Officers see the problem, the place and the evidence—never who sent it.</p>
              </div>
            </div>
            <div className="split">
              <div className="panel">
                <div className="ph">
                  <h3>{openCount} open · {escCount} escalated</h3>
                  <div className="chips">
                    {[['all', 'All'], ['open', 'Open'], ['esc', 'Escalated'], ['res', 'Resolved']].map(([k, l]) => (
                      <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
                    ))}
                  </div>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr><th>Code</th><th>Problem</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {visibleComplaints.length === 0 ? (
                        <tr><td colSpan="3" className="empty">No complaints yet.</td></tr>
                      ) : visibleComplaints.map((c) => (
                        <tr key={c.code} className={`click ${activeComplaint?.code === c.code ? 'sel' : ''}`} onClick={() => setSelected(c.code)}>
                          <td className="mono">{c.code}</td>
                          <td><b>{c.category}</b><br /><span className="note">{c.description?.slice(0, 60)}</span></td>
                          <td><span className={`pill ${PCL[c.status] || 'p-new'}`}>{LBL[c.status] || c.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel">
                <div className="detail">
                  {!activeComplaint ? (
                    <div className="empty">Choose a complaint to inspect.</div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="mono">{activeComplaint.code}</span>
                        <span className={`pill ${PCL[activeComplaint.status] || 'p-new'}`}>{LBL[activeComplaint.status] || activeComplaint.status}</span>
                      </div>
                      <h4>{activeComplaint.category}</h4>
                      <div className="anon">Sender hidden. No name, phone or house number is stored with this complaint.</div>
                      <p>{activeComplaint.description}</p>
                      {activeComplaint.status !== 'res' && (
                        <>
                          <textarea className="field" placeholder="Write an update for this code..." value={replyText} onChange={(e) => setReplyText(e.target.value)} />
                          <div className="acts">
                            <button className="btn line sm" onClick={() => updateComplaint(activeComplaint.code, 'prog', replyText || 'Marked in progress by office.')}>Mark in progress</button>
                            <button className="btn ink sm" onClick={() => updateComplaint(activeComplaint.code, 'res', replyText || 'Resolved by office.')}>Resolve</button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {user.role === 'office' && officeTab === 'schemes' && (
          <section>
            <div className="lede">
              <div>
                <h1>Post a scheme or notice</h1>
                <p>Write it once in plain English. Your backend calls the Bhashini API to translate into Hindi, Bengali, and Nepali for the citizen app.</p>
              </div>
            </div>
            <div className="split">
              <div className="panel">
                <form className="form" onSubmit={postScheme}>
                  <div className="two">
                    <label>Scheme name<input className="field" required placeholder="e.g. Lakshmir Bhandar" value={newScheme.name} onChange={(e) => setNewScheme({ ...newScheme, name: e.target.value })} /></label>
                    <label>Send to<select className="field" value={newScheme.audience} onChange={(e) => setNewScheme({ ...newScheme, audience: e.target.value })}><option>Everyone in the Panchayat</option><option>Women</option><option>Farmers</option><option>Senior citizens</option></select></label>
                  </div>
                  <label>What it is, in plain words<textarea className="field" required placeholder="Simple English description..." value={newScheme.description_en} onChange={(e) => setNewScheme({ ...newScheme, description_en: e.target.value })} /></label>
                  <div className="two">
                    <label>Who can apply<input className="field" value={newScheme.who_can_apply} onChange={(e) => setNewScheme({ ...newScheme, who_can_apply: e.target.value })} /></label>
                    <label>Benefit<input className="field" placeholder="e.g. ₹1,000 a month" value={newScheme.benefit} onChange={(e) => setNewScheme({ ...newScheme, benefit: e.target.value })} /></label>
                  </div>
                  <div><button className="btn blue" type="submit">Publish & auto-translate (Bhashini)</button></div>
                </form>
              </div>

              <div className="panel">
                <div className="ph"><h3>Published schemes ({schemes.length})</h3></div>
                {schemes.length === 0 ? <div className="empty">No schemes published yet.</div> : schemes.map((s) => (
                  <div key={s.id} style={{ padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
                    <b>{s.name}</b> {s.benefit && <span className="note">· {s.benefit}</span>}
                    <p style={{ margin: '6px 0' }}>{s.description_en}</p>
                    {s.translations && Object.keys(s.translations).length > 0 && (
                      <div className="note">
                        HI: {s.translations.hi} | BN: {s.translations.bn} | NE: {s.translations.ne}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {user.role === 'office' && officeTab === 'works' && (
          <section>
            <div className="lede">
              <div>
                <h1>Public works</h1>
                <p>Track ongoing and completed works in {user.unit}.</p>
              </div>
            </div>
            <div className="panel">
              {works.length === 0 ? (
                <div className="empty">No works found in database yet.</div>
              ) : works.map((w) => (
                <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
                  <div>
                    <b>{w.name}</b>
                    <div className="note">{w.contractor} · {w.budget}</div>
                  </div>
                  <div className="mono">{w.progress}%</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ---------- BLOCK OFFICER PAGE ---------- */}
        {user.role === 'block' && (
          <section>
            <div className="lede">
              <div>
                <h1>Block overview</h1>
                <p>Every Gram Panchayat and municipality on one screen. Complaints waiting past 15 days escalate here automatically.</p>
              </div>
            </div>
            <div className="kpis">
              <div className="kpi hot"><span>escalated past 15 days</span><b>{escCount}</b></div>
              <div className="kpi"><span>open complaints</span><b>{blockData.openCount || 0}</b></div>
              <div className="kpi"><span>schemes published</span><b>{schemes.length}</b></div>
              <div className="kpi"><span>total complaints</span><b>{complaints.length}</b></div>
            </div>
            <div className="panel">
              <div className="ph"><h3>What people complain about</h3></div>
              <div className="hb">
                {(blockData.byCategory || []).length === 0 ? (
                  <div className="note">No complaint data yet.</div>
                ) : blockData.byCategory.map((row) => (
                  <div key={row.category}>
                    <span>{row.category}</span>
                    <span className="b"><i style={{ width: `${(Number(row.count) / maxCat) * 100}%` }} /></span>
                    <strong>{row.count}</strong>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}