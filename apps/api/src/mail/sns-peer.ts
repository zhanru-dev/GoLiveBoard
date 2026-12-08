import { GetCallerIdentityCommand, STSClient } from "@aws-sdk/client-sts";

import type { SafeHttpClient } from "../net/safe-http.js";

/**
 * What the SES event stream needs from AWS (FR-AD-7): SNS's signing
 * certificates, the link that confirms a subscription, and the account the
 * server runs in. An abstract class so it is its own injection token; tests
 * replace it.
 */
export abstract class SnsPeer {
  /** The PEM certificate (or public key) at an SNS signing-cert URL. */
  abstract certificate(url: string): Promise<string>;
  /** Visits a subscription's confirmation link. */
  abstract confirm(subscribeUrl: string): Promise<void>;
  /** The AWS account the server's role belongs to. */
  abstract accountId(): Promise<string>;
}

/** Certificates kept, by URL: SNS signs with a handful at most. */
const CERTIFICATES_KEPT = 8;

/** SNS and STS, reached with the host's own role (AWS, docs/06). */
export class AwsSnsPeer extends SnsPeer {
  private readonly certificates = new Map<string, Promise<string>>();
  private account: Promise<string> | undefined;

  constructor(
    private readonly http: SafeHttpClient,
    private readonly sts: Pick<STSClient, "send">,
  ) {
    super();
  }

  static create(http: SafeHttpClient, region: string): AwsSnsPeer {
    return new AwsSnsPeer(http, new STSClient({ region }));
  }

  certificate(url: string): Promise<string> {
    let kept = this.certificates.get(url);
    if (kept === undefined) {
      kept = this.fetchText(url);
      // A failed fetch is not kept: the next message tries again.
      kept.catch(() => this.certificates.delete(url));
      if (this.certificates.size >= CERTIFICATES_KEPT) {
        this.certificates.clear();
      }
      this.certificates.set(url, kept);
    }
    return kept;
  }

  async confirm(subscribeUrl: string): Promise<void> {
    await this.fetchText(subscribeUrl);
  }

  accountId(): Promise<string> {
    this.account ??= this.sts
      .send(new GetCallerIdentityCommand({}))
      .then(({ Account }) => {
        if (Account === undefined) {
          throw new Error("STS named no account");
        }
        return Account;
      });
    // Not kept when it failed: the next message asks again.
    this.account.catch(() => {
      this.account = undefined;
    });
    return this.account;
  }

  private async fetchText(url: string): Promise<string> {
    const response = await this.http.get(url);
    if (response.status !== 200) {
      throw new Error(`SNS answered ${String(response.status)}`);
    }
    return response.body;
  }
}
