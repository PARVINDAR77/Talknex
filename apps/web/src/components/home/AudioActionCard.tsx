'use client';

import React from 'react';
import { LiveVoiceConsole } from './LiveVoiceConsole';

/**
 * Legacy AudioActionCard wrapper cleanly delegates to LiveVoiceConsole
 * (zero robotic browser speechSynthesis).
 */
export function AudioActionCard() {
  return <LiveVoiceConsole />;
}
