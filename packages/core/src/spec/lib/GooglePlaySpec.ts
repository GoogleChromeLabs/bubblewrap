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

import * as fs from 'fs';
import * as path from 'path';
import {androidpublisher_v3 as androidPublisher, google} from 'googleapis';
import {
  GooglePlay,
  PlayStoreTracks,
  asPlayStoreTrack,
} from '../../lib/GooglePlay';

interface MockPlayApi {
  edits: {
    insert: jasmine.Spy;
    delete: jasmine.Spy;
    commit: jasmine.Spy;
    bundles: {
      upload: jasmine.Spy;
      list: jasmine.Spy;
    };
    apks: {
      list: jasmine.Spy;
    };
    tracks: {
      update: jasmine.Spy;
    };
  };
}

function createMockPlayApi(): MockPlayApi {
  return {
    edits: {
      insert: jasmine.createSpy('edits.insert').and.resolveTo({data: {id: 'edit-123'}}),
      delete: jasmine.createSpy('edits.delete').and.resolveTo({data: {}}),
      commit: jasmine.createSpy('edits.commit').and.resolveTo({data: {id: 'edit-123'}}),
      bundles: {
        upload: jasmine.createSpy('edits.bundles.upload').and.callFake(
            async (params?: {media?: {body?: fs.ReadStream}}) => {
              if (params && params.media && params.media.body) {
                params.media.body.destroy();
              }
              return {data: {versionCode: 42}};
            }),
        list: jasmine.createSpy('edits.bundles.list').and.resolveTo({data: {bundles: []}}),
      },
      apks: {
        list: jasmine.createSpy('edits.apks.list').and.resolveTo({data: {apks: []}}),
      },
      tracks: {
        update: jasmine.createSpy('edits.tracks.update').and.resolveTo({data: {}}),
      },
    },
  };
}

describe('asPlayStoreTrack', () => {
  it('accepts all valid Play Store tracks', () => {
    expect(PlayStoreTracks).toEqual(['alpha', 'beta', 'internal', 'production']);
    for (const track of ['alpha', 'beta', 'internal', 'production']) {
      expect(asPlayStoreTrack(track)).toBe(track);
    }
  });

  it('returns null for invalid tracks, empty string, and undefined', () => {
    expect(asPlayStoreTrack('canary')).toBeNull();
    expect(asPlayStoreTrack('PRODUCTION')).toBeNull();
    expect(asPlayStoreTrack('nightly')).toBeNull();
    expect(asPlayStoreTrack('')).toBeNull();
    expect(asPlayStoreTrack(undefined)).toBeNull();
    expect(asPlayStoreTrack()).toBeNull();
  });
});

describe('GooglePlay', () => {
  const packageName = 'com.example.twa';
  const serviceAccountPath = '/path/to/service-account.json';
  const fixturePath = path.join(__dirname, '../../../src/spec/fixtures/add_task.png');

  describe('runtime wiring with googleapis', () => {
    it('constructs a real androidpublisher v3 client lazily without reading keyFile', () => {
      const play = new GooglePlay('/nonexistent/service-account.json');
      const client = (
        play as unknown as {_googlePlayApi: androidPublisher.Androidpublisher}
      )._googlePlayApi;

      expect(client).toBeDefined();
      expect(client.context._options.auth).toEqual(jasmine.any(google.auth.JWT));
      expect(typeof client.edits.insert).toBe('function');
      expect(typeof client.edits.delete).toBe('function');
      expect(typeof client.edits.commit).toBe('function');
      expect(typeof client.edits.bundles.upload).toBe('function');
      expect(typeof client.edits.bundles.list).toBe('function');
      expect(typeof client.edits.apks.list).toBe('function');
      expect(typeof client.edits.tracks.update).toBe('function');
    });
  });

  describe('constructor', () => {
    it('configures JWT auth with androidpublisher scope and creates v3 client', () => {
      const mockJwt = {
        keyFile: serviceAccountPath,
      } as unknown as InstanceType<typeof google.auth.JWT>;
      const mockApi = createMockPlayApi();
      const jwtSpy = spyOn(google.auth, 'JWT').and.returnValue(mockJwt);
      const publisherSpy = spyOn(google, 'androidpublisher').and.returnValue(
        mockApi as unknown as androidPublisher.Androidpublisher,
      );

      const play = new GooglePlay(serviceAccountPath);

      expect(play).toBeDefined();
      expect(jwtSpy).toHaveBeenCalledWith({
        keyFile: serviceAccountPath,
        scopes: ['https://www.googleapis.com/auth/androidpublisher'],
      });
      expect(publisherSpy).toHaveBeenCalledWith({
        version: 'v3',
        auth: mockJwt,
      });
    });

    it('throws when google.androidpublisher returns falsy', () => {
      const mockJwt = {} as unknown as InstanceType<typeof google.auth.JWT>;
      spyOn(google.auth, 'JWT').and.returnValue(mockJwt);
      spyOn(google, 'androidpublisher').and.returnValue(
        undefined as unknown as androidPublisher.Androidpublisher,
      );

      expect(() => new GooglePlay(serviceAccountPath))
          .toThrowError('Could not create a Google Play API client');
    });
  });

  describe('API operations', () => {
    let mockApi: MockPlayApi;
    let googlePlay: GooglePlay;

    beforeEach(() => {
      mockApi = createMockPlayApi();
      const mockJwt = {} as unknown as InstanceType<typeof google.auth.JWT>;
      spyOn(google.auth, 'JWT').and.returnValue(mockJwt);
      spyOn(google, 'androidpublisher').and.returnValue(
        mockApi as unknown as androidPublisher.Androidpublisher,
      );
      googlePlay = new GooglePlay(serviceAccountPath);
    });

    describe('#performPlayOperation', () => {
      it('inserts an edit, runs the operation, and deletes the edit by default', async () => {
        const operation = jasmine.createSpy('operation').and.resolveTo('operation-result');

        const result = await googlePlay.performPlayOperation(packageName, operation);

        expect(result).toBe('operation-result');
        expect(mockApi.edits.insert).toHaveBeenCalledWith({packageName});
        expect(operation).toHaveBeenCalledWith('edit-123');
        expect(mockApi.edits.delete).toHaveBeenCalledWith({
          editId: 'edit-123',
          packageName,
        });
      });

      it('skips deleting the edit when commitEdit is true', async () => {
        const operation = jasmine.createSpy('operation').and.resolveTo(undefined);

        await googlePlay.performPlayOperation(packageName, operation, true);

        expect(mockApi.edits.insert).toHaveBeenCalledWith({packageName});
        expect(operation).toHaveBeenCalledWith('edit-123');
        expect(mockApi.edits.delete).not.toHaveBeenCalled();
      });

      it('throws when edits.insert returns no edit id', async () => {
        mockApi.edits.insert.and.resolveTo({data: {}});
        const operation = jasmine.createSpy('operation');

        await expectAsync(googlePlay.performPlayOperation(packageName, operation))
            .toBeRejectedWithError('Could not create a Google Play edit');
        expect(operation).not.toHaveBeenCalled();
        expect(mockApi.edits.delete).not.toHaveBeenCalled();
      });
    });

    describe('#publishBundle', () => {
      it('uploads the bundle, updates the track with retained bundles, and commits', async () => {
        const callOrder: string[] = [];
        let capturedStream: fs.ReadStream | undefined;

        mockApi.edits.bundles.upload.and.callFake(
            async (params: {media: {body: fs.ReadStream}}) => {
              callOrder.push('upload');
              capturedStream = params.media.body;
              params.media.body.destroy();
              return {data: {versionCode: 42}};
            });
        mockApi.edits.tracks.update.and.callFake(async () => {
          callOrder.push('tracks.update');
          return {data: {}};
        });
        mockApi.edits.commit.and.callFake(async () => {
          callOrder.push('commit');
          return {data: {id: 'edit-123'}};
        });

        await googlePlay.publishBundle(
            'production',
            fixturePath,
            packageName,
            [40, 41],
            'edit-123',
        );

        expect(capturedStream).toEqual(jasmine.any(fs.ReadStream));
        expect(capturedStream?.path).toBe(fixturePath);
        expect(mockApi.edits.bundles.upload).toHaveBeenCalledWith(
            {
              ackBundleInstallationWarning: false,
              editId: 'edit-123',
              packageName,
              media: {
                body: jasmine.any(fs.ReadStream),
              },
            },
            {
              timeout: 180000,
            },
        );
        expect(mockApi.edits.tracks.update).toHaveBeenCalledWith({
          track: 'production',
          packageName,
          editId: 'edit-123',
          requestBody: {
            releases: [{
              versionCodes: ['42', '40', '41'],
              status: 'completed',
            }],
            track: 'production',
          },
        });
        expect(mockApi.edits.commit).toHaveBeenCalledWith({
          changesNotSentForReview: false,
          editId: 'edit-123',
          packageName,
        });
        expect(callOrder).toEqual(['upload', 'tracks.update', 'commit']);
      });

      it('throws when upload response omits versionCode without updating tracks or committing',
          async () => {
            mockApi.edits.bundles.upload.and.callFake(
                async (params: {media: {body: fs.ReadStream}}) => {
                  params.media.body.destroy();
                  return {data: {}};
                });

            await expectAsync(googlePlay.publishBundle(
                'internal',
                fixturePath,
                packageName,
                [],
                'edit-123',
            )).toBeRejectedWithError('Version code could not be found from Play API.');

            expect(mockApi.edits.tracks.update).not.toHaveBeenCalled();
            expect(mockApi.edits.commit).not.toHaveBeenCalled();
          });
    });

    describe('#getLargestVersionCode', () => {
      it('returns the largest versionCode across bundles', async () => {
        mockApi.edits.bundles.list.and.resolveTo({
          data: {
            bundles: [{versionCode: 10}, {versionCode: 42}, {versionCode: 7}],
          },
        });

        const largest = await googlePlay.getLargestVersionCode(packageName, 'edit-123');

        expect(mockApi.edits.bundles.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
        expect(largest).toBe(42);
      });

      it('throws when bundles are missing from the response', async () => {
        mockApi.edits.bundles.list.and.resolveTo({data: {}});

        await expectAsync(googlePlay.getLargestVersionCode(packageName, 'edit-123'))
            .toBeRejectedWithError('No bundles found from Google Play');
      });
    });

    describe('#versionExists', () => {
      it('returns true when versionCode exists in apks and skips bundles.list', async () => {
        mockApi.edits.apks.list.and.resolveTo({
          data: {
            apks: [{versionCode: 10}, {versionCode: 20}],
          },
        });

        const exists = await googlePlay.versionExists(packageName, 20, 'edit-123');

        expect(exists).toBeTrue();
        expect(mockApi.edits.apks.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
        expect(mockApi.edits.bundles.list).not.toHaveBeenCalled();
      });

      it('returns true when versionCode is absent from apks but present in bundles', async () => {
        mockApi.edits.apks.list.and.resolveTo({
          data: {
            apks: [{versionCode: 10}],
          },
        });
        mockApi.edits.bundles.list.and.resolveTo({
          data: {
            bundles: [{versionCode: 30}, {versionCode: 40}],
          },
        });

        const exists = await googlePlay.versionExists(packageName, 30, 'edit-123');

        expect(exists).toBeTrue();
        expect(mockApi.edits.apks.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
        expect(mockApi.edits.bundles.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
      });

      it('returns false when versionCode exists in neither apks nor bundles', async () => {
        mockApi.edits.apks.list.and.resolveTo({data: {}});
        mockApi.edits.bundles.list.and.resolveTo({
          data: {
            bundles: [{versionCode: 10}],
          },
        });

        const exists = await googlePlay.versionExists(packageName, 99, 'edit-123');

        expect(exists).toBeFalse();
        expect(mockApi.edits.apks.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
        expect(mockApi.edits.bundles.list).toHaveBeenCalledWith({
          packageName,
          editId: 'edit-123',
        });
      });
    });
  });
});
