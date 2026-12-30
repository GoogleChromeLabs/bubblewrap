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

import {JdkHelper} from '@bubblewrap/core';
import {constants, promises as fs} from 'fs';
import {homedir} from 'os';
import {basename, dirname, isAbsolute, join, posix, win32} from 'path';

/** Returns absolute PATH entries, including quoted Windows paths and the Path key. */
export function getPathEntries(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  const paths = platform === 'win32' ? win32 : posix;
  const value = env.PATH ?? (platform === 'win32' ? env.Path : undefined) ?? '';
  return value.split(paths.delimiter)
      .map((entry) => platform === 'win32' ? entry.replace(/^"(.*)"$/, '$1') : entry)
      .filter((entry) => (platform !== 'win32' || !entry.includes('"')) &&
          paths.isAbsolute(entry));
}

async function* candidatePaths(env: NodeJS.ProcessEnv): AsyncGenerator<string> {
  const java = process.platform === 'win32' ? 'java.exe' : 'java';
  for (const bin of getPathEntries(env, process.platform)) {
    try {
      // Follow alternatives (e.g. /usr/bin/java -> /etc/alternatives/java).
      const executable = await fs.realpath(join(bin, java));
      yield dirname(dirname(executable));
    } catch {
      // Most PATH entries do not contain java.
    }
  }

  if (process.platform !== 'linux' && process.platform !== 'darwin') return;
  const sdkman = env.SDKMAN_CANDIDATES_DIR ||
      join(env.SDKMAN_DIR || join(homedir(), '.sdkman'), 'candidates');
  const roots = [join(sdkman, 'java')];
  if (process.platform === 'linux') roots.push('/usr/lib/jvm');
  for (const root of roots.filter(isAbsolute)) {
    try {
      const names = (await fs.readdir(root)).sort();
      if (root === roots[0]) yield join(root, 'current');
      for (const name of names) yield join(root, name);
    } catch {
      // An optional installation directory may be missing or inaccessible.
    }
  }
}

async function isExecutable(file: string): Promise<boolean> {
  await fs.access(file, constants.X_OK);
  return (await fs.stat(file)).isFile();
}

/** Finds JDKs compatible with Bubblewrap, without running programs found on PATH. */
export async function* findJdkPaths(env: NodeJS.ProcessEnv = process.env): AsyncGenerator<string> {
  const seen = new Set<string>();
  for await (const candidate of candidatePaths(env)) {
    let root: string;
    try {
      root = await fs.realpath(candidate);
      // Bubblewrap stores the macOS bundle path, not its Contents/Home directory.
      if (process.platform === 'darwin' && basename(root) === 'Home' &&
          basename(dirname(root)) === 'Contents') {
        root = dirname(dirname(root));
      }
      if (seen.has(root)) continue;
      seen.add(root);
      const bin = join(JdkHelper.getJavaHome(root, process), 'bin');
      const suffix = process.platform === 'win32' ? '.exe' : '';
      // A release file alone also matches a JRE, which has no compiler.
      if (!await isExecutable(join(bin, 'java' + suffix)) ||
          !await isExecutable(join(bin, 'javac' + suffix))) continue;
    } catch {
      continue;
    }
    if ((await JdkHelper.validatePath(root)).isOk()) yield root;
  }
}
