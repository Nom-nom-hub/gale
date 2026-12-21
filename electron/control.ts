/**
 * Real mouse and keyboard control for Windows.
 *
 * Each call runs one short PowerShell script that calls the Win32 input API
 * through Add-Type. This avoids native add-ons, so there is nothing to compile
 * and nothing to bundle per Electron version. Every script sets per-monitor
 * DPI awareness first, so coordinates are physical screen pixels.
 */

import { spawn } from 'node:child_process';
import { keyTokenToVk } from './lib/actions.ts';

export type PhysicalPoint = { x: number; y: number };

export type ForegroundInfo = {
  hwnd: number;
  title: string;
  className: string;
  processName: string;
  /** Window rectangle in physical pixels. */
  left: number;
  top: number;
  width: number;
  height: number;
};

const NATIVE_CS = `
using System;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class GaleNative {
  [DllImport("user32.dll")] static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT rect);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr dwExtraInfo; }
  [StructLayout(LayoutKind.Explicit)] struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public INPUTUNION u; }
  const uint INPUT_KEYBOARD = 1;
  const uint KEYEVENTF_KEYUP = 0x0002;
  const uint KEYEVENTF_UNICODE = 0x0004;
  const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  const uint MOUSEEVENTF_LEFTUP = 0x0004;
  const uint MOUSEEVENTF_WHEEL = 0x0800;
  const uint MOUSEEVENTF_HWHEEL = 0x01000;
  public static void Init() {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { try { SetProcessDPIAware(); } catch { } }
  }
  public static void Move(int x, int y) { SetCursorPos(x, y); }
  public static void Click(int x, int y, int count) {
    if (x >= 0 && y >= 0) SetCursorPos(x, y);
    Thread.Sleep(40);
    for (int i = 0; i < count; i++) {
      mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
      Thread.Sleep(28);
      mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
      if (i < count - 1) Thread.Sleep(90);
    }
  }
  public static void Scroll(int x, int y, int notches) {
    if (x >= 0 && y >= 0) SetCursorPos(x, y);
    Thread.Sleep(40);
    mouse_event(MOUSEEVENTF_WHEEL, 0, 0, -120 * notches, UIntPtr.Zero);
  }
  public static void ScrollSide(int x, int y, int notches) {
    if (x >= 0 && y >= 0) SetCursorPos(x, y);
    Thread.Sleep(40);
    mouse_event(MOUSEEVENTF_HWHEEL, 0, 0, 120 * notches, UIntPtr.Zero);
  }
  static void Key(ushort vk, bool up) {
    INPUT[] a = new INPUT[1];
    a[0].type = INPUT_KEYBOARD;
    a[0].u.ki.wVk = vk;
    a[0].u.ki.wScan = 0;
    a[0].u.ki.dwFlags = up ? KEYEVENTF_KEYUP : 0;
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
    Thread.Sleep(10);
  }
  public static void Keys(int[] vks) {
    int last = vks.Length - 1;
    for (int i = 0; i < last; i++) Key((ushort)vks[i], false);
    Key((ushort)vks[last], false);
    Key((ushort)vks[last], true);
    for (int i = last - 1; i >= 0; i--) Key((ushort)vks[i], true);
  }
  static void SendUnicode(char c, bool up) {
    INPUT[] a = new INPUT[1];
    a[0].type = INPUT_KEYBOARD;
    a[0].u.ki.wVk = 0;
    a[0].u.ki.wScan = (ushort)c;
    a[0].u.ki.dwFlags = KEYEVENTF_UNICODE | (up ? KEYEVENTF_KEYUP : 0);
    SendInput(1, a, Marshal.SizeOf(typeof(INPUT)));
    if (!up) Thread.Sleep(4);
  }
  public static void TypeText(string text) {
    string cr = ((char)13).ToString();
    foreach (char c in text) {
      if (c == cr) continue;
      if (c == '\\n') { Key(0x0D, false); Key(0x0D, true); continue; }
      if (c == '\\t') { Key(0x09, false); Key(0x09, true); continue; }
      SendUnicode(c, false);
      SendUnicode(c, true);
    }
  }
  // Wraps a value as a JSON string. Built from char codes so the C# source stays plain.
  static string Q(string s) {
    string q = ((char)34).ToString();
    string b = ((char)92).ToString();
    string r = ((char)13).ToString();
    string n = ((char)10).ToString();
    string t = ((char)9).ToString();
    string v = s.Replace(b + b, b + b + b + b).Replace(q, b + q).Replace(r, " ").Replace(n, " ").Replace(t, " ");
    return q + v + q;
  }
  public static string Foreground() {
    IntPtr h = GetForegroundWindow();
    StringBuilder title = new StringBuilder(512);
    GetWindowText(h, title, 512);
    StringBuilder cls = new StringBuilder(256);
    GetClassName(h, cls, 256);
    uint pid = 0;
    GetWindowThreadProcessId(h, out pid);
    string proc = "";
    try { proc = System.Diagnostics.Process.GetProcessById((int)pid).ProcessName; } catch { }
    RECT r;
    if (!GetWindowRect(h, out r)) { r = new RECT(); }
    return "{" + Q("hwnd") + ":" + h.ToInt64()
      + "," + Q("title") + ":" + Q(title.ToString())
      + "," + Q("className") + ":" + Q(cls.ToString())
      + "," + Q("processName") + ":" + Q(proc)
      + "," + Q("left") + ":" + r.Left + "," + Q("top") + ":" + r.Top
      + "," + Q("width") + ":" + (r.Right - r.Left) + "," + Q("height") + ":" + (r.Bottom - r.Top) + "}";
  }
}
`;

const SCRIPT_HEAD = [
  "$ErrorActionPreference = 'Stop'",
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
  "Add-Type -TypeDefinition @'",
  NATIVE_CS,
  "'@",
  '[GaleNative]::Init()',
].join('\n');

export function inputSupported(): boolean {
  return process.platform === 'win32';
}

export function runPowerShell(script: string, timeoutMs = 20_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new Error('Mouse and keyboard control is only available on Windows in this stage.'));
      return;
    }
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill();
      } catch {
        // The process already exited.
      }
      reject(new Error('The input helper took too long to answer.'));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => (stdout += String(chunk)));
    child.stderr.on('data', (chunk) => (stderr += String(chunk)));
    child.on('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('The input helper could not start.'));
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(describePowerShellError(stderr)));
    });
  });
}

function describePowerShellError(stderr: string): string {
  const line = stderr
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => /Exception|Error|not recognized|denied/i.test(part));
  if (!line) return 'The mouse or keyboard action did not run.';
  const short = line.replace(/^.*?Exception[:\s]*/i, '').slice(0, 140);
  return `The mouse or keyboard action did not run: ${short}`;
}

async function run(input: string): Promise<void> {
  await runPowerShell(`${SCRIPT_HEAD}\n${input}`);
}

export async function getForegroundInfo(): Promise<ForegroundInfo> {
  if (!inputSupported()) {
    return { hwnd: 0, title: '', className: '', processName: '', left: 0, top: 0, width: 0, height: 0 };
  }
  try {
    const out = await runPowerShell(`${SCRIPT_HEAD}\n[GaleNative]::Foreground()`);
    const parsed = JSON.parse(out) as Partial<ForegroundInfo>;
    return {
      hwnd: Number(parsed.hwnd) || 0,
      title: typeof parsed.title === 'string' ? parsed.title : '',
      className: typeof parsed.className === 'string' ? parsed.className : '',
      processName: typeof parsed.processName === 'string' ? parsed.processName : '',
      left: Number(parsed.left) || 0,
      top: Number(parsed.top) || 0,
      width: Math.max(0, Number(parsed.width) || 0),
      height: Math.max(0, Number(parsed.height) || 0),
    };
  } catch {
    return { hwnd: 0, title: '', className: '', processName: '', left: 0, top: 0, width: 0, height: 0 };
  }
}

export async function movePointer(point: PhysicalPoint): Promise<void> {
  await run(`[GaleNative]::Move(${Math.round(point.x)},${Math.round(point.y)})`);
}

export async function clickAt(point: PhysicalPoint, count = 1): Promise<void> {
  await run(`[GaleNative]::Click(${Math.round(point.x)},${Math.round(point.y)},${count === 2 ? 2 : 1})`);
}

export async function typeText(text: string): Promise<void> {
  const encoded = Buffer.from(text, 'utf8').toString('base64');
  await run(
    `$t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encoded}'))\n[GaleNative]::TypeText($t)`,
  );
}

export async function pressKeys(tokens: string[]): Promise<void> {
  const codes: number[] = [];
  for (const token of tokens) {
    const vk = keyTokenToVk(token);
    if (vk === null) throw new Error(`Unknown key "${token}".`);
    codes.push(vk);
  }
  if (codes.length === 0) throw new Error('No key was given.');
  await run(`[GaleNative]::Keys(@(${codes.join(',')}))`);
}

export async function scrollAt(
  point: PhysicalPoint | null,
  direction: 'up' | 'down' | 'left' | 'right',
  amount: number,
): Promise<void> {
  const x = point ? Math.round(point.x) : -1;
  const y = point ? Math.round(point.y) : -1;
  const notches = Math.max(1, Math.min(15, Math.round(amount)));
  if (direction === 'left' || direction === 'right') {
    const signed = direction === 'right' ? notches : -notches;
    await run(`[GaleNative]::ScrollSide(${x},${y},${signed})`);
    return;
  }
  const signed = direction === 'down' ? notches : -notches;
  await run(`[GaleNative]::Scroll(${x},${y},${signed})`);
}
