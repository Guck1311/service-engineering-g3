<script setup lang="ts">
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
</script>

<template>
  <div class="d-flex align-items-center gap-2">
    <span class="text-white-50 small">
      <i class="bi bi-person-circle" aria-hidden="true"></i>
      {{ session.username }}
    </span>
    <span v-if="session.isAdmin" class="badge text-bg-warning" title="Can edit the catalogue"
      >ADMIN</span
    >
    <button type="button" class="btn btn-outline-light btn-sm" @click="session.logout()">
      Logout
    </button>
  </div>
</template>
