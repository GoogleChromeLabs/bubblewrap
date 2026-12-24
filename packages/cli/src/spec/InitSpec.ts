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
import {Config, KeyTool, TwaGenerator, TwaManifest} from '@bubblewrap/core';
import {init} from '../lib/cmds/init';
import {enUS as messages} from '../lib/strings';
import {MockPrompt} from './mock/MockPrompt';

describe('init', () => {
  beforeEach(() => {
    mock({});
  });

  afterEach(() => {
    mock.restore();
  });

  it('asks for a single password when creating a signing key', async () => {
    const manifestUrl = 'https://example.com/manifest.json';
    spyOn(TwaManifest, 'fromWebManifest').and.resolveTo(
        TwaManifest.fromWebManifestJson(new URL(manifestUrl), {
          name: 'Example',
          icons: [{src: '/icon.png', sizes: '512x512'}],
        }));
    spyOn(TwaGenerator.prototype, 'createTwaProject').and.resolveTo();
    const createSigningKey = spyOn(KeyTool.prototype, 'createSigningKey').and.resolveTo();

    const prompt = new MockPrompt();
    const promptPassword = spyOn(prompt, 'promptPassword').and.callThrough();
    [
      // Web app.
      'example.com', '/',
      // Android app.
      'Example', 'Example', 'com.example.twa', '1', 'standalone', 'default', '#FFFFFF',
      // Launcher icons and splash screen.
      '#FFFFFF', 'https://example.com/icon.png', '',
      // Optional features.
      '', 'false', 'false',
      // Signing key.
      'android.keystore', 'android',
      // Creation of the signing key.
      'true', 'Name', 'Unit', 'Organization', 'US', 'store pass',
    ].forEach((answer) => prompt.addMessage(answer));

    await expectAsync(init({manifest: manifestUrl}, new Config('/path/to/jdk', ''), prompt))
        .toBeResolvedTo(true);

    expect(promptPassword).toHaveBeenCalledTimes(1);
    expect(promptPassword.calls.mostRecent().args[0]).toBe(messages.promptKeystorePassword);
    expect(createSigningKey).toHaveBeenCalledOnceWith({
      fullName: 'Name',
      organizationalUnit: 'Unit',
      organization: 'Organization',
      country: 'US',
      password: 'store pass',
      keypassword: 'store pass',
      alias: 'android',
      path: 'android.keystore',
    });
  });
});
