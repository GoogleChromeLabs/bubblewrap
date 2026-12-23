/*
 * Copyright 2019 Google Inc. All Rights Reserved.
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

import {TwaGenerator} from '../../lib/TwaGenerator';
import {TwaManifest, TwaManifestJson} from '../../lib/TwaManifest';
import {ImageHelper} from '../../lib/ImageHelper';
import {MockLog} from '../../lib/mock/MockLog';
import * as mockFs from 'mock-fs';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {existsSync} from 'fs';

const CHROMEOS_ARC_FEATURE =
    '<uses-feature android:name="org.chromium.arc" android:required="true" />';
const OPTIONAL_TOUCHSCREEN_FEATURE =
    '<uses-feature android:name="android.hardware.touchscreen" android:required="false" />';

function createTwaManifest(isChromeOSOnly: boolean): TwaManifest {
  return new TwaManifest({
    packageId: 'com.example.twa',
    host: 'example.com',
    name: 'Example App',
    launcherName: 'Example',
    startUrl: '/',
    iconUrl: 'https://example.com/icon.png',
    themeColor: '#00ff00',
    navigationColor: '#000000',
    backgroundColor: '#0000ff',
    appVersion: '1',
    signingKey: {
      path: './my-keystore',
      alias: 'my-alias',
    },
    isChromeOSOnly: isChromeOSOnly,
  } as TwaManifestJson);
}

describe('TwaGenerator', () => {
  it('Builds an instance of TwaGenerator', () => {
    const twaGenerator = new TwaGenerator();
    expect(twaGenerator).not.toBeNull();
  });

  describe('#createTwaProject', () => {
    let targetDirectory: string;

    beforeEach(() => {
      targetDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'bubblewrap-twa-generator-'));
      // Avoid network access and image processing: icons are not under test here.
      spyOn(ImageHelper.prototype, 'fetchIcon')
          .and.resolveTo({} as Awaited<ReturnType<ImageHelper['fetchIcon']>>);
      spyOn(ImageHelper.prototype, 'generateIcon').and.resolveTo();
    });

    afterEach(() => {
      fs.rmSync(targetDirectory, {recursive: true, force: true});
    });

    async function generateAndroidManifest(isChromeOSOnly: boolean): Promise<string> {
      const twaGenerator = new TwaGenerator();
      await twaGenerator.createTwaProject(
          targetDirectory, createTwaManifest(isChromeOSOnly), new MockLog());
      return fs.readFileSync(
          path.join(targetDirectory, 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf-8');
    }

    it('Writes the templated files before resolving', async () => {
      const androidManifest = await generateAndroidManifest(false);
      expect(androidManifest).toContain('package="com.example.twa"');
      const javaFile = path.join(
          targetDirectory, 'app', 'src', 'main', 'java', 'com', 'example', 'twa',
          'LauncherActivity.java');
      expect(fs.readFileSync(javaFile, 'utf-8')).toContain('package com.example.twa;');
    });

    it('Adds the ChromeOS features when isChromeOSOnly is true', async () => {
      const androidManifest = await generateAndroidManifest(true);
      expect(androidManifest).toContain(CHROMEOS_ARC_FEATURE);
      expect(androidManifest).toContain(OPTIONAL_TOUCHSCREEN_FEATURE);
    });

    it('Omits the ChromeOS features when isChromeOSOnly is false', async () => {
      const androidManifest = await generateAndroidManifest(false);
      expect(androidManifest).not.toContain(CHROMEOS_ARC_FEATURE);
      expect(androidManifest).not.toContain(OPTIONAL_TOUCHSCREEN_FEATURE);
    });
  });

  describe('#removeTwaProject', () => {
    it('Removes project files', async () => {
      mockFs({
        '/root': {
          'app': {
            'build.gradle': 'build.gradle content',
            'src': {
              'AndroidManifest.xml': 'Android Manifest',
            },
          },
          'gradle': {
            'gradlew.bat': 'gradlew content',
          },
          'settings.gradle': 'settings.gradle',
          'gradle.properties': 'gradle.properties',
          'build.gradle': 'build.gradle',
          'gradlew': 'gradlew',
          'gradlew.bat': 'gradle.bat',
          'twa-manifest.json': 'twa-manifest.json',
          'android.keystore': 'keystore',
        },
      });

      const twaGenerator = new TwaGenerator();
      await twaGenerator.removeTwaProject('/root');
      expect(existsSync('/root/app')).toBeFalse();
      expect(existsSync('/root/gradle')).toBeFalse();
      expect(existsSync('/root/settings.gradle')).toBeFalse();
      expect(existsSync('/root/build.gradle')).toBeFalse();
      expect(existsSync('/root/gradlew')).toBeFalse();
      expect(existsSync('/root/gradlew.bat')).toBeFalse();
      expect(existsSync('/root/twa-manifest.json')).toBeTrue();
      expect(existsSync('/root/android.keystore')).toBeTrue();
      mockFs.restore();
    });
  });
});
