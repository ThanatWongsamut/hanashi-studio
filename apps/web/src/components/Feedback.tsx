import { cancelJob, useFeedback } from '../lib/feedback.ts';
import { Modal } from './Modal.tsx';
import { Button } from './ui/button.tsx';

export function Feedback() {
  const { progress, toast } = useFeedback();
  return (
    <>
      <div id="toast" role="status" hidden={!toast}>
        {toast}
      </div>
      {progress && (
        <Modal id="progress" aria-labelledby="jobMessage">
          <div className="spinner" />
          <h2 id="jobMessage" aria-live="polite">
            {progress.message}
          </h2>
          <p id="jobHint">
            {progress.action === 'script'
              ? 'The script will be saved automatically in Scripts.'
              : 'Closing this request won’t stop a queued ComfyUI render.'}
          </p>
          <Button
            variant="small"
            id="stop"
            disabled={!progress.id || progress.stopping}
            onClick={cancelJob}
          >
            {progress.stopping ? 'Cancelling…' : 'Cancel'}
          </Button>
        </Modal>
      )}
    </>
  );
}
