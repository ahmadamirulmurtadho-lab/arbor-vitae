"use strict";

export const AMI_SATUSEHAT_STATUS="WAITING_FOR_OFFICIAL_CREDENTIAL";

export const AMI_SATUSEHAT_CONFIG=Object.freeze({
  work_package:"AMI-SATUSEHAT-001",
  status:AMI_SATUSEHAT_STATUS,
  enabled:false,
  authorized_for_use:false,
  authentication:"oauth2_client_credentials",
  sandbox_token_endpoint:"https://api-satusehat-stg.dto.kemkes.go.id/oauth2/v1/accesstoken",
  production_token_endpoint:"https://api-satusehat.kemkes.go.id/oauth2/v1/accesstoken",
  grant_type:"client_credentials",
  server_environment:Object.freeze(["SATUSEHAT_CLIENT_ID","SATUSEHAT_CLIENT_SECRET","SATUSEHAT_ENV"]),
  optional_environment:Object.freeze(["SATUSEHAT_ORGANIZATION_ID"]),
  token_request_implemented:false,
  live_probe_enabled:false,
  frontend_token_storage:false
});

export function satusehatAdapterStatus(){
  return Object.freeze({
    tool:"satusehat",
    status:AMI_SATUSEHAT_STATUS,
    enabled:false,
    authorized_for_use:false,
    token_request_implemented:false,
    live_probe_enabled:false,
    next_action:"Founder must provide official credentials through Worker secrets and explicitly authorize a scoped implementation review."
  });
}

