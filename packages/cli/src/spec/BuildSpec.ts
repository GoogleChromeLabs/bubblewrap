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

import mock from 'mock-fs';
import {AndroidSdkTools, Config, GradleWrapper, JarSigner, KeyTool, MockLog, TwaManifest}
  from '@bubblewrap/core';
import {build} from '../lib/cmds/build';
import {computeChecksum} from '../lib/cmds/shared';
import {enUS as messages} from '../lib/strings';
import {MockPrompt} from './mock/MockPrompt';

const PASSWORD_VARIABLES = ['BUBBLEWRAP_KEYSTORE_PASSWORD', 'BUBBLEWRAP_KEY_PASSWORD'];

describe('build', () => {
  const config = new Config('/path/to/jdk', '/path/to/sdk');
  const environment = {...process.env};
  let prompt: MockPrompt;
  let promptPassword: jasmine.Spy;
  let printMessage: jasmine.Spy;
  let canReadKey: jasmine.Spy;
  let apksigner: jasmine.Spy;
  let jarsigner: jasmine.Spy;

  beforeEach(() => {
    PASSWORD_VARIABLES.forEach((name) => delete process.env[name]);

    const manifest = '{}';
    mock({
      'twa-manifest.json': manifest,
      'manifest-checksum.txt': computeChecksum(Buffer.from(manifest)),
      'app/build/outputs/apk/release/app-release-unsigned.apk': '',
    });
    spyOn(TwaManifest, 'fromFile').and.resolveTo({
      signingKey: {path: 'my keys/android.keystore', alias: 'android'},
    } as TwaManifest);

    const androidSdkTools = jasmine.createSpyObj<AndroidSdkTools>(
        'AndroidSdkTools', ['checkBuildTools', 'zipalignOnlyVerification', 'apksigner']);
    androidSdkTools.checkBuildTools.and.resolveTo(true);
    spyOn(AndroidSdkTools, 'create').and.resolveTo(androidSdkTools);
    spyOn(GradleWrapper.prototype, 'assembleRelease');
    spyOn(GradleWrapper.prototype, 'bundleRelease');
    apksigner = androidSdkTools.apksigner;
    jarsigner = spyOn(JarSigner.prototype, 'sign');
    canReadKey = spyOn(KeyTool.prototype, 'canReadKey');

    prompt = new MockPrompt();
    promptPassword = spyOn(prompt, 'promptPassword').and.callThrough();
    printMessage = spyOn(prompt, 'printMessage');
  });

  afterEach(() => {
    mock.restore();
    PASSWORD_VARIABLES.forEach((name) => {
      delete process.env[name];
      if (environment[name] !== undefined) {
        process.env[name] = environment[name];
      }
    });
  });

  function expectSignedWith(path: string, alias: string, storePass: string, keyPass: string): void {
    expect(apksigner).toHaveBeenCalledOnceWith(
        path, storePass, alias, keyPass, './app-release-unsigned-aligned.apk',
        './app-release-signed.apk');
    expect(jarsigner).toHaveBeenCalledOnceWith(
        {path, alias}, storePass, keyPass, './app/build/outputs/bundle/release/app-release.aab',
        './app-release-bundle.aab');
  }

  function promptedPasswords(): string[] {
    return promptPassword.calls.allArgs().map(([message]) => message);
  }

  it('only asks for the keystore password if it is the password of the key', async () => {
    canReadKey.and.resolveTo(true);
    prompt.addMessage('store pass');

    await expectAsync(build(config, {_: []}, new MockLog(), prompt)).toBeResolvedTo(true);

    expect(promptedPasswords()).toEqual([messages.promptKeystorePassword]);
    expect(canReadKey).toHaveBeenCalledOnceWith({
      path: 'my keys/android.keystore',
      alias: 'android',
      password: 'store pass',
      keypassword: 'store pass',
    });
    expectSignedWith('"my keys/android.keystore"', 'android', '"store pass"', '"store pass"');
  });

  it('asks for the key password if the key has its own', async () => {
    canReadKey.and.resolveTo(false);
    prompt.addMessage('store pass');
    prompt.addMessage('key pass');

    await expectAsync(build(config, {_: []}, new MockLog(), prompt)).toBeResolvedTo(true);

    expect(promptedPasswords())
        .toEqual([messages.promptKeystorePassword, messages.promptKeyPassword]);
    expectSignedWith('"my keys/android.keystore"', 'android', '"store pass"', '"key pass"');
  });

  it('asks for the password of the key in --signingKeyPath and --signingKeyAlias', async () => {
    canReadKey.and.resolveTo(true);
    prompt.addMessage('store pass');
    const args = {_: [], signingKeyPath: 'test keys/test.keystore', signingKeyAlias: 'test'};

    await expectAsync(build(config, args, new MockLog(), prompt)).toBeResolvedTo(true);

    expect(printMessage).toHaveBeenCalledWith(
        messages.messageEnterPasswords('test keys/test.keystore', 'test'));
    expect(canReadKey).toHaveBeenCalledOnceWith({
      path: 'test keys/test.keystore',
      alias: 'test',
      password: 'store pass',
      keypassword: 'store pass',
    });
    expectSignedWith('"test keys/test.keystore"', 'test', '"store pass"', '"store pass"');
  });

  it('uses the passwords in the environment as they are', async () => {
    process.env['BUBBLEWRAP_KEYSTORE_PASSWORD'] = 'store pass';
    process.env['BUBBLEWRAP_KEY_PASSWORD'] = 'key pass';

    await expectAsync(build(config, {_: []}, new MockLog(), prompt)).toBeResolvedTo(true);

    expect(promptPassword).not.toHaveBeenCalled();
    expect(canReadKey).not.toHaveBeenCalled();
    expectSignedWith('"my keys/android.keystore"', 'android', '"store pass"', '"key pass"');
  });

  it('doesn\'t ask for passwords with --skipSigning', async () => {
    const args = {_: [], skipSigning: true};

    await expectAsync(build(config, args, new MockLog(), prompt)).toBeResolvedTo(true);

    expect(promptPassword).not.toHaveBeenCalled();
    expect(apksigner).not.toHaveBeenCalled();
    expect(jarsigner).not.toHaveBeenCalled();
  });
});
