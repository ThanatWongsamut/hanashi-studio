import { ChevronDown, ExternalLink, X } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { statusResponse, type Account } from '@hanashi/contracts';
import { api, client } from '../../lib/api.ts';
import { Icon, Modal } from '../../components/Modal.tsx';
import { Button } from '../../components/ui/button.tsx';
import { updateSettings, useSettings } from './settings.ts';

const labels: Record<Account, string> = {
  connected: 'Signed in with ChatGPT through Codex CLI.',
  pending: 'Finish signing in in your browser.',
  other: 'Your CLI uses another sign-in. Switch to ChatGPT to use this studio.',
  missing: 'Codex CLI was not found. Install it and restart Hanashi.',
  offline: 'Cannot reach the local studio. Restart the server.',
  'signed-out': 'Sign in with ChatGPT to start generating scripts.',
};
export function useAccount() {
  const query = useQuery({
    queryKey: ['account'],
    queryFn: () => api('status', statusResponse),
    refetchInterval: (query) => (query.state.data?.account === 'pending' ? 2500 : false),
    staleTime: 30000,
  });
  return query.isError ? 'offline' : query.data?.account;
}
export function Connection({
  open,
  onOpen,
  onClose,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const account = useAccount();
  const status = account ? labels[account] : 'Checking sign-in…';
  const model = useSettings((s) => s.model);
  const login = useMutation({
    mutationFn: () => api('login', z.object({ ok: z.boolean() }), {}),
    onSuccess: () => client.invalidateQueries({ queryKey: ['account'] }),
  });
  return (
    <>
      <Button
        id="connect"
        className={account === 'connected' ? 'connected' : ''}
        title={status}
        onClick={onOpen}
      >
        <span className="dot" />
        Codex CLI
        <Icon as={ChevronDown} />
      </Button>
      {open && (
        <Modal id="settings" onDismiss={onClose} aria-labelledby="settingsTitle">
          <div className="row">
            <h2 id="settingsTitle">Codex CLI</h2>
            <Button aria-label="Close" onClick={onClose}>
              <Icon as={X} />
            </Button>
          </div>
          <p id="status" aria-live="polite">
            {login.error?.message ?? status}
          </p>
          {(account === 'signed-out' || account === 'other') && (
            <Button
              variant="small"
              id="signin"
              disabled={login.isPending}
              onClick={() => login.mutate()}
            >
              Sign in with ChatGPT
              <Icon as={ExternalLink} />
            </Button>
          )}
          <label>
            Model override (optional)
            <input
              type="text"
              id="model"
              placeholder="Codex default"
              maxLength={80}
              value={model}
              onChange={(e) => updateSettings({ model: e.currentTarget.value })}
            />
          </label>
          <p>
            Uses your installed CLI and ChatGPT plan. Your preview, writing prompt and story settings go
            to Codex. Scripts are saved in this project.
          </p>
          <Button variant="primary" id="saveModel" onClick={onClose}>
            Done
          </Button>
        </Modal>
      )}
    </>
  );
}
