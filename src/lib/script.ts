import type { ScriptStep } from '../types';

export const DEMO_PROMPT = 'Catch me up on the Q3 launch thread and draft a reply.';

/**
 * The scripted task used by mock mode. It touches nothing on the machine. The
 * preview panel draws the pointer, highlight and annotation on top of the view.
 *
 * Geometry is expressed in percent of the preview so it lines up with the
 * sample desktop and stays sensible over a live capture too.
 */
export const SCRIPT_STEPS: ScriptStep[] = [
  {
    id: 'read-screen',
    phase: 'think',
    title: 'Reading your screen',
    detail: 'Mapping your windows and the open thread.',
    duration: 1500,
  },
  {
    id: 'open-mail',
    phase: 'act',
    title: 'Opening Mail',
    detail: 'The launch thread is already open.',
    duration: 1750,
    target: { x: 14, y: 27 },
    cursorLabel: 'Opening Mail',
  },
  {
    id: 'read-thread',
    phase: 'act',
    title: 'Reading the thread',
    detail: 'One open question: the launch date.',
    duration: 1750,
    target: { x: 46, y: 42 },
    cursorLabel: 'Reading the thread',
  },
  {
    id: 'mark-date',
    phase: 'act',
    title: 'Marking the decision',
    detail: 'Highlighting the date Maya proposed.',
    duration: 1850,
    target: { x: 49, y: 57 },
    cursorLabel: 'Marking the date',
    annotation: {
      x: 22.1,
      y: 48.2,
      width: 30.1,
      height: 12.4,
      label: 'Launch date · 14 Jan',
    },
  },
  {
    id: 'draft-reply',
    phase: 'act',
    title: 'Drafting a reply in Notes',
    detail: 'Draft saved. Nothing has been sent.',
    duration: 1850,
    target: { x: 79, y: 58 },
    cursorLabel: 'Drafting in Notes',
  },
];
