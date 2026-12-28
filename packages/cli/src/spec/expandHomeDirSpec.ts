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
import {expandHomeDir} from '../lib/expandHomeDir';

describe('expandHomeDir', () => {
  const linux = {platform: 'linux'} as NodeJS.Process;
  const windows = {platform: 'win32'} as NodeJS.Process;

  it('expands a leading ~', () => {
    expect(expandHomeDir('~', linux)).toBe(posix.join(homedir()));
    expect(expandHomeDir('~/Android/Sdk', linux)).toBe(posix.join(homedir(), 'Android', 'Sdk'));
  });

  it('uses only backslashes on Windows', () => {
    const expected = win32.join(homedir(), 'Android', 'Sdk');
    expect(expandHomeDir('~/Android/Sdk', windows)).toBe(expected);
    expect(expandHomeDir('~\\Android\\Sdk', windows)).toBe(expected);
  });

  it('doesn\'t expand ~\\ on other platforms', () => {
    expect(expandHomeDir('~\\Android\\Sdk', linux)).toBe('~\\Android\\Sdk');
  });

  it('returns values that aren\'t strings unchanged', () => {
    // minimist returns these for `--jdkPath` and for `--jdkPath=~/a --jdkPath=~/b`.
    for (const value of [true, ['~/a', '~/b']]) {
      expect(expandHomeDir(value as unknown as string, linux)).toBe(value as unknown as string);
    }
  });

  it('doesn\'t change other paths', () => {
    for (const path of ['', '/path/to/sdk', './sdk', '~user/sdk', '~sdk', '/path/~/sdk']) {
      expect(expandHomeDir(path, linux)).toBe(path);
      expect(expandHomeDir(path, windows)).toBe(path);
    }
  });
});
