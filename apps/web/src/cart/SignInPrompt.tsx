import { signIn } from '../auth/session';
import { Dialog } from './Dialog';

export function SignInPrompt({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Sign in to add items" onClose={onClose}>
      <p>
        You need to be signed in to build a cart. Nothing was added. Sign in and your choice will be
        waiting on the menu.
      </p>
      <div className="actions">
        <button className="btn btn-secondary" type="button" onClick={onClose}>
          Keep browsing
        </button>
        <button className="btn btn-primary" type="button" onClick={() => signIn()}>
          Sign in
        </button>
      </div>
    </Dialog>
  );
}
