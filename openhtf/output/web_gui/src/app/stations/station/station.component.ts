/**
 * Copyright 2022 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/**
 * Component representing a station.
 */

import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';

import { ConfigService } from '../../core/config.service';
import { Station } from '../../shared/models/station.model';
import { TestState } from '../../shared/models/test-state.model';

import { StationService } from './station.service';

export class StationDeselectedEvent {}

const subscriptionRetryMs = 200;
const subscriptionRetryBackoff = 1.08;
const subscriptionRetryMax = 1500;

@Component({
  selector: 'htf-station',
  templateUrl: './station.component.html',
  styleUrls: ['./station.component.scss'],
})
export class StationComponent implements OnDestroy, OnInit {
  @Input() selectedStation: Station;
  @Output() onDeselectStation = new EventEmitter<StationDeselectedEvent>();

  selectedTest: TestState|null = null;  // Selected in the history.
  showIncidentQr = false;

  constructor(
      private stationService: StationService, private config: ConfigService,
      private sanitizer: DomSanitizer) {}

  // Angular strips data: image URLs bound to [src] unless they are marked safe;
  // the QR comes from the station's own server.
  get incidentQrSource(): SafeUrl {
    return this.sanitizer.bypassSecurityTrustUrl(this.selectedStation.incidentReportQr);
  }

  get activeTest(): TestState|null {
    if (this.selectedTest !== null) {
      return this.selectedTest;
    }
    return this.stationService.getTest(this.selectedStation);
  }

  get dashboardEnabled() {
    return this.config.dashboardEnabled;
  }

  get hasError() {
    return this.stationService.hasError;
  }

  get isLoading() {
    return this.stationService.isSubscribing;
  }

  get isOnline() {
    return !(this.hasError || this.isLoading);
  }

  // Attribution line for the lockout banner; empty when there is nothing
  // beyond the locked flag to show.
  get lockoutUpdatedText(): string {
    const station = this.selectedStation;
    if (!station || !station.lockoutLocked) {
      return '';
    }
    const by = station.lockoutLastUpdatedBy;
    const at = station.lockoutLastUpdatedAt;
    if (by && at) {
      return `Locked by ${by} at ${at}`;
    }
    if (by) {
      return `Locked by ${by}`;
    }
    if (at) {
      return `Locked at ${at}`;
    }
    return '';
  }

  get lockoutUnlockProgressText(): string {
    const station = this.selectedStation;
    if (!station || !station.lockoutLocked || !station.lockoutUnlockProgress) {
      return '';
    }
    const progress = station.lockoutUnlockProgress;
    return `${progress.completedRuns}/${
        progress.requiredRuns} unique collars ran, ${
        progress.completedSuccesses}/${progress.requiredSuccesses} passed`;
  }

  // Human-readable explanation of the DDNS indicator, shown on hover.
  get ddnsTooltip(): string {
    const station = this.selectedStation;
    if (!station || !station.ddnsStatus) {
      return '';
    }
    const hostname = station.ddnsHostname || 'the station hostname';
    switch (station.ddnsStatus) {
      case 'MATCH':
        return `${hostname} resolves to ${station.ddnsResolvedIp}, ` +
            `which matches the station's IP (${station.host}).`;
      case 'MISMATCH':
        return `${hostname} resolves to ${station.ddnsResolvedIp}, ` +
            `but the station's IP is ${station.host}. The DDNS record is stale.`;
      default:
        return `Could not resolve ${hostname}. The DDNS record may be ` +
            `missing or DNS may be unavailable.`;
    }
  }

  ngOnInit() {
    this.stationService.subscribe(
        this.selectedStation, subscriptionRetryMs, subscriptionRetryBackoff,
        subscriptionRetryMax);
  }

  ngOnDestroy() {
    this.stationService.unsubscribe();
  }

  goBack() {
    this.onDeselectStation.emit(new StationDeselectedEvent());
  }

  restartStation() {
    this.stationService.restart(this.selectedStation);
  }

  cancelTest() {
    this.stationService.cancel(this.selectedStation);
  }

  manualReload() {
    this.stationService.refresh();
  }

  onSelectTest(test: TestState) {
    this.selectedTest = test;
  }
}
