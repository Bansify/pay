import React from 'react';
import type { SealTone } from '../types';
import { signinUrl } from '../lib/format';

interface StatePanelProps {
  icon: string;
  tone: SealTone;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function StatePanel({ icon, tone, title, description, action }: StatePanelProps) {
  return (
    <div className="panel state-panel">
      <span className={`seal seal-${tone} seal-md`} aria-hidden="true">
        <span className="material-symbols-outlined">{icon}</span>
      </span>
      <div className="state-panel-body">
        <h3>{title}</h3>
        <p className="muted">{description}</p>
        {action && <div className="panel-actions">{action}</div>}
      </div>
    </div>
  );
}

export function SignInPanel({
  contextText = 'Use your Bansify account to manage your Bansify Plus membership, unlocked benefits and receipts.',
}: {
  contextText?: string;
}) {
  return (
    <StatePanel
      icon="lock"
      tone="purple"
      title="Sign in to continue"
      description={contextText}
      action={
        <a className="primary-btn" href={signinUrl()}>
          Sign in with Bansify
        </a>
      }
    />
  );
}
