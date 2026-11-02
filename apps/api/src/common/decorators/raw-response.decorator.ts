import { SetMetadata } from "@nestjs/common";

export const RAW_RESPONSE_KEY = "rawResponse";

/** Skip the JSON envelope. Used for the CSV template download. */
export const RawResponse = () => SetMetadata(RAW_RESPONSE_KEY, true);
