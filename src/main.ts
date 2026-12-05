import { Game } from './core/Game';
import './ui/styles.css';

const app = document.getElementById('app')!;
const loading = document.getElementById('loading')!;
const fill = document.getElementById('loading-fill')!;
const text = document.getElementById('loading-text')!;

const game = new Game(app);

game
  .init((f, t) => {
    fill.style.width = `${Math.round(f * 100)}%`;
    text.textContent = t;
  })
  .then(() => {
    loading.classList.add('is-done');
    setTimeout(() => loading.remove(), 600);
    game.start();
  })
  .catch((err: unknown) => {
    console.error(err);
    text.textContent = 'Das Spiel konnte nicht gestartet werden. Bitte Seite neu laden.';
  });

// Für Tests in der Browser-Konsole
(window as unknown as { game: Game }).game = game;
