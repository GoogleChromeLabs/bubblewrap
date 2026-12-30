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

import minimist from 'minimist';
import mock from 'mock-fs';
import {Config, KeyTool, TwaGenerator, TwaManifest} from '@bubblewrap/core';
import {init} from '../lib/cmds/init';
import {enUS as messages} from '../lib/strings';
import {MockPrompt} from './mock/MockPrompt';

describe('init', () => {
  const manifestUrl = 'https://example.com/manifest.json';
  const config = new Config('/path/to/jdk', '');

  beforeEach(() => {
    mock({});
    spyOn(TwaManifest, 'fromWebManifest').and.resolveTo(
        TwaManifest.fromWebManifestJson(new URL(manifestUrl), {
          name: 'Example',
          icons: [{src: '/icon.png', sizes: '512x512'}],
        }));
    spyOn(TwaGenerator.prototype, 'createTwaProject').and.resolveTo();
  });

  afterEach(() => {
    mock.restore();
  });

  function initPrompt(featureAnswers: string[]): MockPrompt {
    const prompt = new MockPrompt();
    [
      // Web app.
      'example.com', '/',
      // Android app.
      'Example', 'Example', 'com.example.twa', '1', 'standalone', 'default', '#FFFFFF',
      // Launcher icons and splash screen.
      '#FFFFFF', 'https://example.com/icon.png', '',
      // Optional features.
      '', ...featureAnswers,
      // Signing key.
      'android.keystore', 'android',
    ].forEach((answer) => prompt.addMessage(answer));
    return prompt;
  }

  it('enables both optional features without asking for confirmation', async () => {
    const prompt = initPrompt([]);
    prompt.addMessage('false');
    const args = minimist(['--playBilling', '--locationDelegation=true']);
    await init({manifest: manifestUrl, ...args}, config, prompt);

    const manifest = await TwaManifest.fromFile('twa-manifest.json');
    expect(manifest.features).toEqual({
      playBilling: {enabled: true},
      locationDelegation: {enabled: true},
    });
  });

  it('skips both confirmations when the features are explicitly disabled', async () => {
    const prompt = initPrompt([]);
    prompt.addMessage('false');
    const args = minimist(['--no-playBilling', '--locationDelegation=false']);
    await init({manifest: manifestUrl, ...args}, config, prompt);

    const manifest = await TwaManifest.fromFile('twa-manifest.json');
    expect(manifest.features).toEqual({});
  });

  it('still prompts for a feature with no flag', async () => {
    const prompt = initPrompt(['true']);
    prompt.addMessage('false');
    const confirm = spyOn(prompt, 'promptConfirm').and.callThrough();
    const args = minimist(['--no-locationDelegation']);
    await init({manifest: manifestUrl, ...args}, config, prompt);

    expect(confirm).toHaveBeenCalledWith(messages.promptPlayBilling, false);
    const manifest = await TwaManifest.fromFile('twa-manifest.json');
    expect(manifest.features).toEqual({playBilling: {enabled: true}});
  });

  it('rejects an invalid feature value before fetching the manifest', async () => {
    const args = minimist(['--playBilling=maybe']);
    await expectAsync(init({manifest: manifestUrl, ...args}, config, new MockPrompt()))
        .toBeRejectedWithError(/--playBilling/);
    expect(TwaManifest.fromWebManifest).not.toHaveBeenCalled();
  });

  it('asks for a single password when creating a signing key', async () => {
    const createSigningKey = spyOn(KeyTool.prototype, 'createSigningKey').and.resolveTo();
    const prompt = initPrompt(['false', 'false']);
    const promptPassword = spyOn(prompt, 'promptPassword').and.callThrough();
    [
      'true', 'Name', 'Unit', 'Organization', 'US', 'store pass',
    ].forEach((answer) => prompt.addMessage(answer));

    await expectAsync(init({manifest: manifestUrl}, config, prompt)).toBeResolvedTo(true);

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
