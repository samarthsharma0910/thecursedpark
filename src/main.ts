import { startGame } from './core/game';
import { createLoading } from './ui/loading';
import { waitForLandscape } from './ui/mobile';

void waitForLandscape().then(() => {
  const loading = createLoading();
  loading.intro.then(startGame).then(loading.done, (error) => {
    console.error(error);
    loading.fail();
  });
});