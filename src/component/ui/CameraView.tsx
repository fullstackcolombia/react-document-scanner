/** The viewfinder: the video fills it and the controls float over it, so none scrolls away. */
import type { Scanner } from '../hooks/useScanner';
import { format, type Labels } from '../labels';
import { Button } from './Button';
import { EmptyState } from './EmptyState';

export function CameraView({ scanner, labels }: { scanner: Scanner; labels: Labels }) {
  const { camera, cameraState: state, attach, importer, flow, store, photo } = scanner;
  const { attachOverlay, countdown, detected, dismiss } = scanner.live;
  const off = state.status === 'idle';
  const mirror = state.facing === 'user' ? ' rds-mirror' : '';
  const count = store.pages.length;
  return (
    <div className="rds-camera">
      <div className={`rds-stage${mirror}`}>
        {/* Stay mounted while off, ready to receive the stream. */}
        <video
          ref={attach}
          className="rds-video"
          autoPlay
          playsInline
          muted
          hidden={off}
          aria-hidden="true"
        />
        <canvas ref={attachOverlay} className="rds-overlay" hidden={off} aria-hidden="true" />

        {off && (
          <EmptyState text={labels.cameraOff} icon="camera">
            <Button
              variant="primary"
              icon="camera"
              label={labels.startCamera}
              data-rds-focus=""
              onClick={() => void scanner.startCamera().catch(() => {})}
            />
          </EmptyState>
        )}
        {state.status === 'starting' && <EmptyState text={labels.starting} busy />}

        {!off && (
          <>
            <div className="rds-hud rds-hud-top">
              {detected && !photo && <span className="rds-chip">{labels.sheetDetected}</span>}
              <span className="rds-spacer" />
              {state.torchAvailable && (
                <Button
                  variant="hud"
                  compact="always"
                  icon="torch"
                  label={state.torch ? labels.torchOff : labels.torchOn}
                  aria-pressed={state.torch}
                  onClick={() => void camera.setTorch(!state.torch)}
                />
              )}
              {state.canSwitch && (
                <Button
                  variant="hud"
                  compact="always"
                  icon="switch"
                  label={labels.switchCamera}
                  onClick={() => camera.switchCamera()}
                />
              )}
              <Button
                variant="hud"
                compact="always"
                icon="cameraOff"
                label={labels.stopCamera}
                onClick={() => camera.stop()}
              />
            </div>
            {countdown !== null && (
              <div className="rds-countdown">
                <span className="rds-chip">{format(labels.countdown, countdown)}</span>
                <Button variant="hud" icon="close" label={labels.cancel} onClick={dismiss} />
              </div>
            )}
            <div className="rds-hud rds-hud-bottom">
              <span>
                {!flow.retakeId && count > 0 && (
                  <Button
                    variant="hud"
                    compact="narrow"
                    icon="pages"
                    label={format(labels.showPages, count)}
                    onClick={() => flow.goTo('pages')}
                  />
                )}
              </span>
              <Button
                className="rds-shutter"
                compact="always"
                label={labels.capture}
                data-rds-focus=""
                disabled={state.status !== 'live' || importer.busy}
                onClick={() => void scanner.capture().catch(() => {})}
              />
              <span>
                {!photo && !flow.retakeId && count > 0 && (
                  <Button
                    variant="hud"
                    compact="narrow"
                    icon="crop"
                    label={labels.adjustLast}
                    onClick={() => flow.openEditor(store.pages.at(-1)!.id, 'capture')}
                  />
                )}
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
