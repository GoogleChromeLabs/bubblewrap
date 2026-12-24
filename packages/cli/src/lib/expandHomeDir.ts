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

/**
 * Replaces a leading `~` with the user's home directory. Only `~` and `~/` are supported, plus
 * `~\` on Windows. Other paths, including `~user`, are returned unchanged.
 * @param {string} path the path entered by the user.
 * @param {NodeJS.Process} currentProcess information from the OS process.
 * @returns {string} the path with the home directory expanded.
 */
export function expandHomeDir(path: string, currentProcess: NodeJS.Process = process): string {
  const homePrefix = currentProcess.platform === 'win32' ? /^~(?=$|[\\/])/ : /^~(?=$|\/)/;
  // `path` isn't a string if the option was used without a value, so don't call its methods here.
  return homePrefix.test(path) ? homedir() + path.slice(1) : path;
}
