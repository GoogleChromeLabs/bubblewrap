/*
 * Copyright 2026 Google Inc. All Rights Reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import {homedir} from 'os';
import {posix, win32} from 'path';

/**
 * Replaces a leading `~` with the user's home directory. Only `~` and `~/` are supported, plus
 * `~\` on Windows. Other paths, including `~user`, are returned unchanged.
 * @param {string} path the path entered by the user.
 * @param {NodeJS.Process} currentProcess information from the OS process.
 * @returns {string} the path with the home directory expanded.
 */
export function expandHomeDir(path: string, currentProcess: NodeJS.Process = process): string {
  // minimist returns `true` for an option without a value, and an array for a repeated option.
  if (typeof path !== 'string') {
    return path;
  }
  const isWindows = currentProcess.platform === 'win32';
  const homePrefix = isWindows ? /^~(?=$|[\\/])/ : /^~(?=$|\/)/;
  const joinPath = isWindows ? win32.join : posix.join;
  return homePrefix.test(path) ? joinPath(homedir(), path.slice(1)) : path;
}
