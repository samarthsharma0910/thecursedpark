import { startGame } from './core/game';
import { createLoading } from './ui/loading';
import { waitForLandscape } from './ui/mobile';

void waitForLandscape().then(() => {
  const loading = createLoading();
  loading.intro.then(startGame).then(loading.done, (error) => {
    console.error(error);
    const msg = error instanceof Error ? error.message : String(error);
    loading.fail(msg.slice(0, 120));
  });
});