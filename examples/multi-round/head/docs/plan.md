# Plan

## Goal

Retry failed uploads so a flaky network does not lose work.

## Behaviour

An upload that fails is retried, waiting longer each time, and the person is told only when the last retry fails. The first wait is one second and each wait is twice the one before, up to a limit of thirty seconds so that nobody waits for long.

## Limits

An upload is tried at most three times. After the third failure the file is kept in the browser and offered again on the next visit.

## Out of scope

Resumable uploads and background sync.
