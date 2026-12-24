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

import {AndroidSdkTools, Config, MockLog} from '@bubblewrap/core';
import minimist from 'minimist';
import {install} from '../lib/cmds/install';

describe('install', () => {
  const originalArgv = process.argv;
  let androidSdkTools: jasmine.SpyObj<AndroidSdkTools>;

  beforeEach(() => {
    androidSdkTools = jasmine.createSpyObj('AndroidSdkTools', ['install']);
    spyOn(AndroidSdkTools, 'create').and.resolveTo(androidSdkTools);
  });

  afterEach(() => {
    process.argv = originalArgv;
  });

  async function runInstall(...args: string[]): Promise<void> {
    process.argv = ['node', 'bubblewrap.js', 'install', ...args];
    const config = new Config('/path/to/jdk', '/path/to/android-sdk');
    await install(minimist(process.argv.slice(2)), config, new MockLog());
  }

  it('uses the default APK when no parameters are given', async () => {
    await runInstall();
    expect(androidSdkTools.install).toHaveBeenCalledOnceWith('./app-release-signed.apk', []);
  });

  it('doesn\'t pass --apkFile=value through to adb', async () => {
    await runInstall('--apkFile=./folder/app.apk');
    expect(androidSdkTools.install).toHaveBeenCalledOnceWith('./folder/app.apk', []);
  });

  it('doesn\'t pass --apkFile or its value through to adb when separated by a space', async () => {
    await runInstall('--verbose', '--apkFile', './folder/app.apk');
    expect(androidSdkTools.install).toHaveBeenCalledOnceWith('./folder/app.apk', []);
  });

  it('doesn\'t pass the global Bubblewrap parameters through to adb', async () => {
    await runInstall('--config', './config.json', '--fetchEngine=node-fetch', '--verbose=true');
    expect(androidSdkTools.install).toHaveBeenCalledOnceWith('./app-release-signed.apk', []);
  });

  it('passes extra parameters through to adb', async () => {
    await runInstall('-t', '--apkFile', './folder/app.apk', '-r', '--abi', 'arm64-v8a', '-d');
    expect(androidSdkTools.install).toHaveBeenCalledOnceWith(
        './folder/app.apk', ['-t', '--abi', 'arm64-v8a', '-d']);
  });
});
