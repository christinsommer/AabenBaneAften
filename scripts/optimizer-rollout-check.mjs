// Both pre-deploy and final verification tolerate a temporary container failure.
export async function waitForOptimizerCheck(check, waitMinutes, {
  now=Date.now,
  pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
  onRetry=()=>console.log('Optimizer verification failed; retrying within the rollout wait window...'),
}={}) {
  const deadline=now()+waitMinutes*60000;
  for(;;) {
    try {await check();return;}
    catch(error) {
      const remaining=deadline-now();
      if(remaining<=0)throw error;
      onRetry();await pause(Math.min(30000,remaining));
    }
  }
}
