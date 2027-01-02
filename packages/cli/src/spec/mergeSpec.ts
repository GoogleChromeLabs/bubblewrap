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

import {fetchUtils, TwaManifest} from '@bubblewrap/core';
import minimist from 'minimist';
import {merge} from '../lib/cmds/merge';

type TwaManifestJson = ReturnType<TwaManifest['toJson']>;

describe('merge', () => {
  let saveToFile: jasmine.Spy;

  beforeEach(() => {
    spyOn(TwaManifest, 'fromFile').and.resolveTo(new TwaManifest({
      packageId: 'com.pwa.test',
      host: 'pwa.test',
      name: 'Old name',
      launcherName: 'Old short',
      display: 'standalone',
      startUrl: '/old',
      themeColor: '#000000',
      navigationColor: '#000000',
      backgroundColor: '#000000',
      webManifestUrl: 'https://pwa.test/manifest.json',
      signingKey: {path: './android.keystore', alias: 'android'},
      appVersion: '1',
    } as TwaManifestJson));
    spyOn(fetchUtils, 'fetch').and.resolveTo({
      status: 200,
      json: async () => ({
        'name': 'New name',
        'short_name': 'New short',
        'display': 'fullscreen',
        'start_url': '/new',
        'icons': [],
      }),
    } as unknown as Awaited<ReturnType<typeof fetchUtils.fetch>>);
    saveToFile = spyOn(TwaManifest.prototype, 'saveToFile').and.resolveTo();
  });

  async function runMerge(...args: string[]): Promise<TwaManifestJson> {
    await merge(minimist(['merge', '--skipVersionUpgrade', ...args]));
    return saveToFile.calls.mostRecent().object.toJson();
  }

  const updated =
      {name: 'New name', launcherName: 'New short', display: 'fullscreen', startUrl: '/new'};

  it('updates all fields without --ignore', async () => {
    expect(await runMerge()).toEqual(jasmine.objectContaining(updated));
  });

  it('only keeps the given field when its name contains the name of another field', async () => {
    expect(await runMerge('--ignore', 'short_name')).toEqual(
        jasmine.objectContaining({...updated, launcherName: 'Old short'}));
    expect(await runMerge('--ignore=displayOverride')).toEqual(
        jasmine.objectContaining(updated));
  });

  it('keeps all fields of a list', async () => {
    const expected = jasmine.objectContaining(
        {...updated, launcherName: 'Old short', startUrl: '/old'});
    expect(await runMerge('--ignore', 'short_name,startUrl')).toEqual(expected);
    expect(await runMerge('--ignore', '[short_name, startUrl]')).toEqual(expected);
    expect(await runMerge('--ignore', 'short_name', '--ignore', 'startUrl')).toEqual(expected);
  });
});
