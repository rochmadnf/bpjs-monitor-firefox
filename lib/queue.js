let queue = Promise.resolve();

export function enqueue(task) {
  if (typeof task !== "function") {
    return Promise.reject(new TypeError("Task must be a function."));
  }

  const execution = queue.then(async () => {
    return await task();
  });

  queue = execution.catch(() => {
    // Keep queue alive after failure.
  });

  return execution;
}

export function clearQueue() {
  queue = Promise.resolve();
}

export async function flushQueue() {
  await queue.catch(() => {});
}

export function isQueueIdle() {
  return queue === Promise.resolve();
}
