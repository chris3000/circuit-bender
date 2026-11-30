/**
 * The front page, at `/`: what the app does, shown more than told, and a way
 * into everything that has an address of its own. The examples, the
 * components and the projects saved in this browser each link to theirs.
 * Every drawing on it is the app's own: the schematic symbols and wire routes
 * of the real circuits, the shelf's parts, the keyboard's keys.
 */
import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { ComponentRegistry } from '@/components/registry/ComponentRegistry';
import { IVORY_KEYS, keysDrawing } from '@/components/art/partArt';
import { exampleCircuits } from '@/examples/circuits';
import { SYLLABUS } from '@/classes/syllabus';
import { SAVES_CHANGED, StorageManager } from '@/storage/StorageManager';
import { isSubcircuitType, listSubcircuits, subscribeLibrary, libraryVersion, type Subcircuit } from '@/subcircuits/library';
import { isBuiltIn } from '@/subcircuits/builtIn';
import type { Component, ComponentDefinition } from '@/types/circuit';
import { ExampleDrawing } from '@/views/PartExamples/ExampleDrawing';
import { followLink } from '@/routing/location';
import { exampleRoute, routePath, type Route } from '@/routing/routes';
import styles from './FrontPage.module.css';

const href = (route: Route) => routePath(route);

/** A link inside the app: followed without reloading the page. */
function Link({ to, className, children, label }: { to: Route; className?: string; children: ReactNode; label?: string }) {
  return <a href={href(to)} className={className} onClick={followLink} aria-label={label}>{children}</a>;
}

/** The projects saved in this browser, kept up to date. */
function useSavedProjects() {
  const version = useSyncExternalStore(
    (listener) => {
      window.addEventListener(SAVES_CHANGED, listener);
      window.addEventListener('storage', listener);
      return () => { window.removeEventListener(SAVES_CHANGED, listener); window.removeEventListener('storage', listener); };
    },
    () => localStorage.getItem('circuit_bender_index') ?? '',
  );
  return useMemo(() => {
    void version;
    return new StorageManager().listCircuits().sort((a, b) => (b.metadata?.modified ?? '').localeCompare(a.metadata?.modified ?? ''));
  }, [version]);
}

/** The components, built in first, kept up to date. */
function useComponents(): Subcircuit[] {
  const version = useSyncExternalStore(subscribeLibrary, libraryVersion);
  return useMemo(() => {
    void version;
    const all = listSubcircuits();
    return [...all.filter((s) => isBuiltIn(s.id)), ...all.filter((s) => !isBuiltIn(s.id))];
  }, [version]);
}

/** The parts on the shelf that are parts in the hand (not a wire's joint, a component's leg or a component). */
function shelfParts(): ComponentDefinition[] {
  return ComponentRegistry.getInstance().listAll()
    .filter((d) => d.type !== 'junction' && d.type !== 'port' && !isSubcircuitType(d.type) && d.shelf?.art);
}

const PartArt = ({ definition }: { definition: ComponentDefinition }) => (
  <svg viewBox="-24 -12 48 24" aria-hidden="true" className={styles.partArt}>
    {definition.shelf!.art!(definition.defaultParameters)}
  </svg>
);

function formatDate(iso: string | undefined): string {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}

// --- Drawings for the things it does ---

/** A scope's trace: a square wave going by, in pink on the dark screen. */
function Trace({ className }: { className?: string }) {
  const wave = Array.from({ length: 12 }, (_, i) => `L ${i * 40} 8 L ${i * 40 + 20} 8 L ${i * 40 + 20} 36 L ${i * 40 + 40} 36 L ${i * 40 + 40} 8`).join(' ');
  return (
    <svg viewBox="0 0 240 44" preserveAspectRatio="none" className={className} aria-hidden="true">
      {[11, 22, 33].map((y) => <line key={y} x1="0" x2="240" y1={y} y2={y} stroke="#3A3A3A" strokeWidth="0.6" />)}
      {[40, 80, 120, 160, 200].map((x) => <line key={x} x1={x} x2={x} y1="0" y2="44" stroke="#3A3A3A" strokeWidth="0.6" />)}
      <g className={styles.traceMove}>
        <path d={`M 0 36 ${wave}`} fill="none" stroke="#FF2D55" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}

/** A few parts from the shelf in a row. */
function PartsRow({ parts }: { parts: ComponentDefinition[] }) {
  const pick = ['resistor', 'capacitor', 'cd40106', 'potentiometer', 'led'].map((t) => parts.find((p) => p.type === t)).filter(Boolean) as ComponentDefinition[];
  return <div className={styles.partsRow}>{pick.map((d) => <PartArt key={d.type} definition={d} />)}</div>;
}

/** A chip with a jumper held between two of its legs. */
function Jumper() {
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true" className={styles.illustration}>
      <rect x="40" y="34" width="80" height="34" rx="4" fill="#222" />
      <circle cx="52" cy="46" r="3" fill="#555" />
      {Array.from({ length: 7 }, (_, i) => (
        <g key={i}>
          <rect x={46 + i * 11} y="26" width="4" height="8" fill="#9A9A9A" />
          <rect x={46 + i * 11} y="68" width="4" height="8" fill="#9A9A9A" />
        </g>
      ))}
      <path d="M 59 26 C 62 0, 98 0, 103 26" fill="none" stroke="#FF2D55" strokeWidth="3" strokeLinecap="round" className={styles.jumper} />
      <circle cx="59" cy="26" r="4" fill="#FF2D55" />
      <circle cx="103" cy="26" r="4" fill="#FF2D55" />
    </svg>
  );
}

/** Two octaves of keys, one of them pressed. */
function Keys() {
  return (
    <svg viewBox="0 0 160 62" aria-hidden="true" className={styles.illustration}>
      <rect x="0" y="0" width="160" height="62" rx="6" fill="#2E2E30" />
      <circle cx="10" cy="9" r="2.4" fill="#FF2D55" />
      {keysDrawing(6, 18, 148, 38, IVORY_KEYS, 16, 0.8)}
    </svg>
  );
}

/** A component: a box with legs and its name, as it is drawn on the canvas. */
function ChipBox() {
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true" className={styles.illustration}>
      <rect x="44" y="12" width="72" height="56" rx="4" fill="#fff" stroke="#222" strokeWidth="2" />
      <text x="80" y="44" textAnchor="middle" fontSize="13" fontWeight="700" fill="#222" fontFamily="'Courier New', monospace">VCO</text>
      {[['CV', 28], ['GATE', 52]].map(([name, y]) => (
        <g key={name}>
          <line x1="22" x2="44" y1={y} y2={y} stroke="#222" strokeWidth="2" />
          <circle cx="22" cy={y} r="3.5" fill="#999" stroke="#666" />
          <text x="49" y={Number(y) + 3} fontSize="7" fill="#222" fontFamily="'Courier New', monospace">{name}</text>
        </g>
      ))}
      <line x1="116" x2="138" y1="40" y2="40" stroke="#222" strokeWidth="2" />
      <circle cx="138" cy="40" r="3.5" fill="#999" stroke="#666" />
      <text x="111" y="43" textAnchor="end" fontSize="7" fill="#222" fontFamily="'Courier New', monospace">OUT</text>
      <rect x="40" y="8" width="80" height="64" rx="7" fill="none" stroke="#FF2D55" strokeWidth="1.5" strokeDasharray="4 3" />
    </svg>
  );
}

/** A front panel: knobs, a switch and a light. */
function Panel() {
  const knob = (x: number, turn: number) => (
    <g transform={`translate(${x} 30)`}>
      <circle r="13" fill="#C9C9C9" stroke="#858585" />
      <circle r="9" fill="#2A2A2A" />
      <line x1="0" y1="0" x2={Math.cos(turn) * 9} y2={Math.sin(turn) * 9} stroke="#FF2D55" strokeWidth="2.5" strokeLinecap="round" />
    </g>
  );
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true" className={styles.illustration}>
      <rect x="2" y="2" width="156" height="76" rx="8" fill="#262626" />
      {knob(30, -2.4)}
      {knob(70, -0.6)}
      <rect x="104" y="18" width="12" height="24" rx="6" fill="#111" stroke="#555" />
      <circle cx="110" cy="25" r="5" fill="#F2F2F2" />
      <circle cx="138" cy="30" r="7" fill="#FF2D55" className={styles.blink} />
      {['WACKY', 'ZANY', 'ON'].map((name, i) => (
        <text key={name} x={[30, 70, 110][i]} y="60" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="1" fill="#9A9A9A" fontFamily="'Courier New', monospace">{name}</text>
      ))}
    </svg>
  );
}

/** The course, unit by unit, as a row of steps. */
function Steps() {
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true" className={styles.illustration}>
      {SYLLABUS.map((unit, i) => (
        <g key={unit.title} transform={`translate(${8 + i * 30} ${56 - i * 11})`}>
          <rect width="26" height={20 + i * 11} rx="4" fill={i === SYLLABUS.length - 1 ? '#FF2D55' : '#222'} opacity={i === SYLLABUS.length - 1 ? 1 : 0.35 + i * 0.16} />
          <text x="13" y="13" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff" fontFamily="'Courier New', monospace">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}

/** An address bar with one of the app's own addresses in it. */
function Address() {
  return (
    <svg viewBox="0 0 160 80" aria-hidden="true" className={styles.illustration}>
      <rect x="4" y="22" width="152" height="30" rx="15" fill="#fff" stroke="#D0D0D0" />
      <circle cx="20" cy="37" r="5" fill="none" stroke="#9A9A9A" strokeWidth="1.5" />
      <text x="31" y="40.5" fontSize="9.5" fill="#222" fontFamily="'Courier New', monospace">/example/<tspan fill="#FF2D55" fontWeight="700">low-drone</tspan></text>
      <rect x="139" y="31" width="1.5" height="12" fill="#FF2D55" className={styles.blink} />
    </svg>
  );
}

// --- The page ---

export function FrontPage() {
  const parts = useMemo(shelfParts, []);
  const projects = useSavedProjects();
  const components = useComponents();
  const examples = useMemo(() => exampleCircuits.map((example) => ({ example, ...example.build() })), []);
  const hero = examples.find((e) => e.example.name === 'Simple Oscillator') ?? examples[0];
  const classCount = SYLLABUS.reduce((n, unit) => n + unit.classes.length, 0);

  const features: Array<{ title: string; text: string; art: ReactNode }> = [
    { title: 'Wire it up', art: <PartsRow parts={parts} />,
      text: `${parts.length} parts, from resistors to synth chips, chosen from two classic books on making electronic music. Drop a part on a wire and it goes in.` },
    { title: 'Hear every voltage', art: <div className={styles.scopeArt}><Trace className={styles.scopeTrace} /></div>,
      text: 'A real circuit solver runs while you play. Put a probe on any wire to see it on the scope, and read volts and hertz on the meter.' },
    { title: 'Bend it live', art: <Jumper />,
      text: 'Hold a jumper between two points and hear what happens. Keep the ones you like as a switch or a button.' },
    { title: 'Play it', art: <Keys />,
      text: "Add a keyboard and play it with the mouse, the computer's keys or a MIDI keyboard. Its octave switch reaches from C1 to C7." },
    { title: 'Make your own parts', art: <ChipBox />,
      text: 'Wrap a circuit up as a component with legs of its own. Change its inside and every copy follows.' },
    { title: 'Give it a front panel', art: <Panel />,
      text: 'Schematic, breadboard and cover: one circuit, drawn three ways. The cover lays out every knob and light as a finished instrument.' },
    { title: 'Learn from nothing', art: <Steps />,
      text: `${classCount} classes in ${SYLLABUS.length} units, from a light and a switch to an instrument of your own. The app checks your circuit as you go.` },
    { title: 'Everything has an address', art: <Address />,
      text: 'Every example, component and saved project has a page address of its own. Bookmark it, and Back and Forward take you between them.' },
  ];

  return (
    <div className={styles.page} data-testid="front-page">
      <header className={styles.top}>
        <Link to={{ kind: 'home' }} className={styles.logo}>Circuit Bender</Link>
        <nav className={styles.nav} aria-label="On this page">
          <a href="#examples">Examples</a>
          <a href="#components">Components</a>
          <a href="#projects">Projects</a>
          <a href="#classes">Classes</a>
          <a href="#parts">Parts</a>
        </nav>
        <Link to={{ kind: 'workbench' }} className={styles.topButton}>Open the workbench</Link>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroText}>
          <p className={styles.kicker}>A synth workshop in your browser</p>
          <h1 className={styles.headline}>Build a circuit.<br />Hear it.<br /><span className={styles.pink}>Bend it.</span></h1>
          <p className={styles.lead}>
            Wire real parts on a schematic or a breadboard. Press play and every voltage is worked out as you listen.
            Then reach in with a jumper and find a sound nobody planned.
          </p>
          <div className={styles.actions}>
            <Link to={{ kind: 'workbench' }} className={styles.primary}>Open the workbench</Link>
            <a href="#examples" className={styles.secondary}>See the examples</a>
          </div>
        </div>
        <Link to={exampleRoute(hero.example)} className={styles.heroCard} label={`Open ${hero.example.name}`}>
          <div className={styles.heroBar}>
            <span className={styles.dot} /> PLAYING <span className={styles.heroName}>{hero.example.name}</span>
          </div>
          <div className={styles.heroDrawing}><ExampleDrawing components={hero.components} connections={hero.connections} /></div>
          <div className={styles.heroScope}><Trace className={styles.scopeTrace} /></div>
        </Link>
      </section>

      <section className={styles.section} aria-labelledby="what">
        <h2 id="what" className={styles.heading}>What you can do</h2>
        <div className={styles.features}>
          {features.map((f) => (
            <div key={f.title} className={styles.feature}>
              <div className={styles.featureArt}>{f.art}</div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section} id="examples" aria-labelledby="examples-title">
        <h2 id="examples-title" className={styles.heading}>Start from an example</h2>
        <p className={styles.sub}>Each one opens on the workbench, ready to play, at an address of its own.</p>
        <div className={styles.cards}>
          {examples.map(({ example, components: parts, connections }) => (
            <Link key={example.name} to={exampleRoute(example)} className={styles.card}>
              <div className={styles.cardDrawing}><ExampleDrawing components={parts} connections={connections} /></div>
              <div className={styles.cardText}>
                <h3>{example.name}</h3>
                <p>{example.description}</p>
                <span className={styles.address}>{href(exampleRoute(example))}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.section} id="components" aria-labelledby="components-title">
        <h2 id="components-title" className={styles.heading}>Components</h2>
        <p className={styles.sub}>Circuits wrapped up as parts. Open one to see its inside and change it.</p>
        <div className={styles.cards}>
          {components.map((sub) => (
            <Link key={sub.id} to={{ kind: 'component', id: sub.id }} className={styles.card}>
              <div className={styles.cardDrawing}>
                <ExampleDrawing components={sub.components as Component[]} connections={sub.connections} />
              </div>
              <div className={styles.cardText}>
                <h3>{sub.name} <span className={styles.tag}>{isBuiltIn(sub.id) ? 'BUILT IN' : 'YOURS'}</span></h3>
                {sub.description && <p>{sub.description}</p>}
                <span className={styles.address}>{href({ kind: 'component', id: sub.id })}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.section} id="projects" aria-labelledby="projects-title">
        <h2 id="projects-title" className={styles.heading}>Your projects</h2>
        <p className={styles.sub}>Circuits saved in this browser. Each has an address of its own.</p>
        {projects.length === 0 ? (
          <p className={styles.empty} data-testid="no-projects">
            Nothing saved yet. Save a circuit on the workbench and it shows up here.
          </p>
        ) : (
          <div className={styles.projects}>
            {projects.map((p) => (
              <Link key={p.id} to={{ kind: 'project', id: p.id }} className={styles.project}>
                <h3>{p.name}</h3>
                <span>{formatDate(p.metadata?.modified)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className={styles.section} id="classes" aria-labelledby="classes-title">
        <h2 id="classes-title" className={styles.heading}>The course</h2>
        <p className={styles.sub}>Taken on the workbench, from the Classes menu. No electronics needed to begin.</p>
        <div className={styles.units}>
          {SYLLABUS.map((unit, i) => (
            <div key={unit.title} className={styles.unit}>
              <div className={styles.unitTitle}><span>{i + 1}</span>{unit.title}</div>
              <ol>
                {unit.classes.map((c) => (
                  <li key={c.number} value={c.number}><b>{c.title}</b><span>{c.builds}</span></li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section} id="parts" aria-labelledby="parts-title">
        <h2 id="parts-title" className={styles.heading}>The parts shelf</h2>
        <div className={styles.parts}>
          {parts.map((d) => (
            <div key={d.type} className={styles.part} title={d.metadata.description}>
              <PartArt definition={d} />
              <span>{d.shelf?.title ?? d.metadata.name}</span>
            </div>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <Link to={{ kind: 'workbench' }} className={styles.primary}>Open the workbench</Link>
        <p>Everything you make is kept in this browser. Export a circuit to a file to take it somewhere else.</p>
      </footer>
    </div>
  );
}
