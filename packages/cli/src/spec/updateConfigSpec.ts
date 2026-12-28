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

import {join} from 'path';
import {homedir} from 'os';
import {Config, MockLog} from '@bubblewrap/core';
import minimist from 'minimist';
import mock from 'mock-fs';
import {DEFAULT_CONFIG_FILE_PATH} from '../lib/config';
import {updateConfig} from '../lib/cmds/updateConfig';

describe('updateConfig', () => {
  beforeEach(() => {
    mock({
      [join(homedir(), 'new-jdk')]: {},
      [join(homedir(), 'new-sdk')]: {},
      [DEFAULT_CONFIG_FILE_PATH]: '{"jdkPath":"/old/jdk","androidSdkPath":"/old/sdk"}',
    });
  });

  afterEach(() => {
    mock.restore();
  });

  it('expands ~ and saves the expanded paths', async () => {
    const args = minimist(['--jdkPath=~/new-jdk', '--androidSdkPath=~/new-sdk']);
    await updateConfig(args, new MockLog());
    const config = await Config.loadConfig(DEFAULT_CONFIG_FILE_PATH);
    expect(config).toEqual(new Config(join(homedir(), 'new-jdk'), join(homedir(), 'new-sdk')));
  });

  it('doesn\'t change the config if the path is missing', async () => {
    await updateConfig(minimist(['--jdkPath']), new MockLog());
    const config = await Config.loadConfig(DEFAULT_CONFIG_FILE_PATH);
    expect(config).toEqual(new Config('/old/jdk', '/old/sdk'));
  });
});
