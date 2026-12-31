/** Resolves once the video knows its size, so a capture right after starting works. */
export function waitForPicture(video: HTMLVideoElement, timeout = 4000): Promise<void> {
  if (video.videoWidth) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      video.removeEventListener('loadedmetadata', done);
      resolve();
    };
    const timer = setTimeout(done, timeout);
    video.addEventListener('loadedmetadata', done);
  });
}
