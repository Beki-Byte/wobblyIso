import { ACHIEVEMENTS } from '../gameplay/achievements';
import type { Progress } from '../gameplay/Progress';
import { DISCOVERIES, STARS } from '../gameplay/Secrets';
import { UNLOCKS } from '../gameplay/unlocks';
import { jobLevel, type TaskRunner } from '../gameplay/tasks/TaskRunner';
import type { TaskDef, TaskKind } from '../gameplay/tasks/types';

type Tab = 'missions' | 'jobs' | 'challenges' | 'achievements' | 'collection';

const TABS: { id: Tab; label: string; kinds?: TaskKind[] }[] = [
  { id: 'missions', label: 'Missionen', kinds: ['main', 'side'] },
  { id: 'jobs', label: 'Jobs', kinds: ['job'] },
  { id: 'challenges', label: 'Herausforderungen', kinds: ['challenge'] },
  { id: 'achievements', label: 'Erfolge' },
  { id: 'collection', label: 'Sammlung' },
];

const KIND_LABEL: Record<TaskKind, string> = { main: 'Hauptmission', side: 'Nebenmission', job: 'Job', challenge: 'Herausforderung' };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Aufgabenbuch (Knopf oben links, Taste J) und Auswahl an den Aufgaben-Tafeln.
 * Reines DOM-Overlay; wird nur bei Bedarf neu aufgebaut (kein Aufwand pro Bild).
 */
export class Journal {
  private readonly root: HTMLDivElement;
  private readonly panel: HTMLDivElement;
  private tab: Tab = 'missions';
  /** gesetzt = Tafel-Modus (Auswahl an einem Ort) */
  private board: { title: string; tasks: TaskDef[] } | null = null;
  /** Ziel aus dem Buch (Startort einer Aufgabe) */
  onTarget: (t: TaskDef | null) => void = () => {};

  constructor(
    parent: HTMLElement,
    private readonly tasks: TaskRunner,
    private readonly progress: Progress,
  ) {
    const btn = document.createElement('button');
    btn.className = 'chip chip--btn journal-btn';
    btn.type = 'button';
    btn.textContent = 'Aufgaben';
    btn.addEventListener('click', () => (this.isOpen ? this.close() : this.open()));
    parent.querySelector('.hud__top')?.appendChild(btn);

    this.root = document.createElement('div');
    this.root.className = 'journal';
    this.root.hidden = true;
    this.root.innerHTML = '<div class="journal__panel"></div>';
    this.panel = this.root.firstElementChild as HTMLDivElement;
    document.body.appendChild(this.root);
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target === this.root) this.close();
    });
    this.panel.addEventListener('click', (e) => this.onClick(e));
    addEventListener('keydown', (e) => {
      if (e.code === 'KeyJ' && !e.repeat) this.isOpen ? this.close() : this.open();
      else if (e.code === 'Escape' && this.isOpen) this.close();
    });
    progress.onChange(() => this.isOpen && this.render());
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(tab?: Tab): void {
    this.board = null;
    if (tab) this.tab = tab;
    this.root.hidden = false;
    this.render();
  }

  openBoard(title: string, tasks: TaskDef[]): void {
    this.board = { title, tasks };
    this.root.hidden = false;
    this.render();
  }

  close(): void {
    this.root.hidden = true;
    this.board = null;
  }

  private onClick(e: MouseEvent): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const id = el.dataset.id;
    const def = id ? this.tasks.tasks.find((t) => t.id === id) : undefined;
    if (act === 'tab') {
      this.tab = el.dataset.tab as Tab;
      this.render();
    } else if (act === 'close') this.close();
    else if (act === 'start' && def) {
      this.close();
      this.tasks.start(def);
    } else if (act === 'target' && def) {
      this.onTarget(def);
      this.close();
    } else if (act === 'equip') {
      const cur = this.progress.equipped('title');
      this.progress.equip('title', cur === el.dataset.id ? null : (el.dataset.id ?? null));
      this.render();
    } else if (act === 'cancel') {
      this.tasks.cancel('Aufgabe abgebrochen.');
      this.render();
    }
  }

  private status(t: TaskDef): string {
    const p = this.progress;
    const bits: string[] = [];
    if (this.tasks.current === t) bits.push('<b class="is-run">läuft gerade</b>');
    if (this.tasks.locked(t)) {
      const need = (t.requires ?? []).filter((r) => p.timesCompleted(r) === 0).map((r) => this.tasks.tasks.find((x) => x.id === r)?.name ?? r);
      bits.push(`gesperrt – erst: ${esc(need.join(', '))}`);
    } else if (!t.repeatable && this.tasks.done(t)) bits.push('<b class="is-done">erledigt ✓</b>');
    if (t.job) bits.push(`Stufe ${jobLevel(p.xp(t.job))} · ${p.orders(t.job)} Aufträge`);
    else if (t.repeatable && p.timesCompleted(t.id)) bits.push(`${p.timesCompleted(t.id)}× geschafft`);
    const best = p.best(t.id);
    if (best !== null) bits.push(`Bestzeit ${best.toFixed(1)} s`);
    return bits.join(' · ');
  }

  private taskRow(t: TaskDef, boardMode: boolean): string {
    const running = this.tasks.current === t;
    const canStart = !this.tasks.isRunning && this.tasks.available(t);
    let buttons = '';
    if (running) buttons = '<button type="button" class="jbtn jbtn--warn" data-act="cancel">Abbrechen</button>';
    else if (boardMode) buttons = canStart ? `<button type="button" class="jbtn" data-act="start" data-id="${t.id}">Starten</button>` : '';
    else if (this.tasks.available(t)) buttons = `<button type="button" class="jbtn jbtn--ghost" data-act="target" data-id="${t.id}">Ziel setzen</button>`;
    return `<li class="jrow jrow--${t.kind}">
      <div class="jrow__main">
        <div class="jrow__kind">${KIND_LABEL[t.kind]} · ${esc(this.tasks.startName(t))}</div>
        <div class="jrow__name">${esc(t.name)}</div>
        <div class="jrow__desc">${esc(t.description)}</div>
        <div class="jrow__status">${this.status(t)}</div>
      </div>
      <div class="jrow__btns">${buttons}</div>
    </li>`;
  }

  private collection(): string {
    const p = this.progress;
    const map = p.hasUnlock('map.stars');
    const missing = STARS.filter((s) => !p.hasStar(s.id));
    const stars = `<li class="jrow jach${p.starCount === STARS.length ? ' is-done' : ''}"><div class="jrow__main">
      <div class="jrow__name">Goldsterne: ${p.starCount} / ${STARS.length}</div>
      <div class="jrow__desc">${map ? 'Die Schatzkarte zeigt die übrigen Sterne auf der Minikarte.' : 'Überall in der Welt versteckt. Ab 10 Sternen gibt es die Schatzkarte.'}</div>
      <div class="jbar"><span style="width:${Math.round((p.starCount / STARS.length) * 100)}%"></span></div>
      ${map && missing.length ? `<div class="jrow__status">Noch offen: ${missing.map((s) => esc(s.hint)).join(' · ')}</div>` : ''}</div></li>`;
    const disc = DISCOVERIES.map((d) => `<li class="jrow jach${p.hasDiscovery(d.id) ? ' is-done' : ''}"><div class="jrow__main"><div class="jrow__name">${p.hasDiscovery(d.id) ? `★ ${esc(d.name)}` : '???'}</div></div></li>`).join('');
    const eq = p.equipped('title');
    const unl = UNLOCKS.map((u) => {
      const has = p.hasUnlock(u.id);
      const btn = has && u.slot === 'title' ? `<button type="button" class="jbtn ${eq === u.id ? '' : 'jbtn--ghost'}" data-act="equip" data-id="${u.id}">${eq === u.id ? 'Aktiv' : 'Anzeigen'}</button>` : '';
      return `<li class="jrow jach${has ? ' is-done' : ''}"><div class="jrow__main"><div class="jrow__name">${has ? '★ ' : ''}${esc(u.name)}</div>
        <div class="jrow__desc">${esc(has ? u.description : u.how)}</div></div><div class="jrow__btns">${btn}</div></li>`;
    }).join('');
    return `<ul class="jlist">${stars}</ul>
      <p class="journal__note">Geheime Orte: ${p.discoveryCount} / ${DISCOVERIES.length}</p><ul class="jlist">${disc}</ul>
      <p class="journal__note">Freischaltungen</p><ul class="jlist">${unl}</ul>`;
  }

  private render(): void {
    const head = (title: string) => `<div class="journal__head"><div class="journal__title">${esc(title)}</div><button type="button" class="jbtn jbtn--ghost" data-act="close">Schließen</button></div>`;
    if (this.board) {
      const busy = this.tasks.isRunning ? '<p class="journal__note">Es läuft schon eine Aufgabe. Erst abschließen oder im Aufgabenbuch abbrechen.</p>' : '';
      this.panel.innerHTML = `${head(this.board.title)}${busy}<ul class="jlist">${this.board.tasks.map((t) => this.taskRow(t, true)).join('')}</ul>`;
      return;
    }
    const tabs = TABS.filter((t) => !t.kinds || this.tasks.tasks.some((x) => t.kinds!.includes(x.kind)));
    if (!tabs.some((t) => t.id === this.tab)) this.tab = tabs[0].id;
    const nav = `<div class="journal__tabs">${tabs.map((t) => `<button type="button" class="jtab${t.id === this.tab ? ' is-on' : ''}" data-act="tab" data-tab="${t.id}">${t.label}</button>`).join('')}</div>`;
    let body = '';
    const tab = TABS.find((t) => t.id === this.tab)!;
    if (tab.kinds) {
      const order: TaskKind[] = ['main', 'side', 'job', 'challenge'];
      const list = this.tasks.tasks.filter((t) => tab.kinds!.includes(t.kind)).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
      body = `<ul class="jlist">${list.map((t) => this.taskRow(t, false)).join('')}</ul>`;
    } else if (tab.id === 'collection') {
      body = this.collection();
    } else {
      const got = ACHIEVEMENTS.filter((a) => this.progress.hasAchievement(a.id)).length;
      body = `<p class="journal__note">${got} von ${ACHIEVEMENTS.length} Erfolgen</p><ul class="jlist">${ACHIEVEMENTS.map((a) => {
        const [cur, goal] = a.progress(this.progress, this.tasks.tasks);
        const done = this.progress.hasAchievement(a.id);
        return `<li class="jrow jach${done ? ' is-done' : ''}"><div class="jrow__main">
          <div class="jrow__name">${done ? '★ ' : ''}${esc(a.name)}</div>
          <div class="jrow__desc">${esc(a.description)}${a.coins ? ` · ${a.coins} Münzen` : ''}</div>
          <div class="jbar"><span style="width:${Math.round((Math.min(cur, goal) / goal) * 100)}%"></span></div>
          <div class="jrow__status">${Math.min(cur, goal)} / ${goal}</div></div></li>`;
      }).join('')}</ul>`;
    }
    const title = UNLOCKS.find((u) => u.id === this.progress.equipped('title'));
    const titleName = title ? title.name.replace(/^Titel „(.*)“$/, '$1') : '';
    this.panel.innerHTML = `${head(titleName ? `Aufgabenbuch · ${titleName}` : 'Aufgabenbuch')}${nav}${body}`;
  }
}
