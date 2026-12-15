<script setup lang="ts">
import type { MarketDeptForestNode } from '../../services/skillMarket/marketDeptTreeFromApi';
import { getDepartmentNodeCode } from '../../services/skillMarket/marketDeptTreeFromApi';

defineOptions({ name: 'VisibilityDepartmentTree' });

withDefaults(
  defineProps<{
    nodes: MarketDeptForestNode[];
    selectedCodes: string[];
    hiddenCodes?: string[];
    disabled?: boolean;
  }>(),
  { hiddenCodes: () => [], disabled: false },
);

const emit = defineEmits<{
  toggle: [code: string, checked: boolean];
}>();

function checked(event: Event): boolean {
  return (event.target as HTMLInputElement).checked;
}
</script>

<template>
  <ul class="visibility-tree">
    <li v-for="node in nodes" :key="getDepartmentNodeCode(node) || node.path">
      <div class="visibility-tree__row">
        <label>
          <input
            type="checkbox"
            :checked="selectedCodes.includes(getDepartmentNodeCode(node))"
            :disabled="
              !getDepartmentNodeCode(node) ||
              disabled ||
              hiddenCodes.includes(getDepartmentNodeCode(node))
            "
            @change="emit('toggle', getDepartmentNodeCode(node), checked($event))"
          />
          <span>{{ node.name }}</span>
          <code v-if="getDepartmentNodeCode(node)">{{ getDepartmentNodeCode(node) }}</code>
        </label>
        <span v-if="hiddenCodes.includes(getDepartmentNodeCode(node))" class="is-hidden"
          >已隐藏</span
        >
      </div>
      <VisibilityDepartmentTree
        v-if="node.children.length"
        :nodes="node.children"
        :selected-codes="selectedCodes"
        :hidden-codes="hiddenCodes"
        :disabled="disabled"
        @toggle="(code, value) => emit('toggle', code, value)"
      />
    </li>
  </ul>
</template>

<style scoped>
.visibility-tree {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.visibility-tree .visibility-tree {
  margin-top: 2px;
  margin-left: 17px;
  padding-left: 13px;
  border-left: 1px solid #e2e8f0;
}

.visibility-tree__row {
  display: flex;
  min-height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 7px;
  border-radius: 6px;
}

.visibility-tree__row:hover {
  background: #f5f8ff;
}

.visibility-tree__row label {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 7px;
  color: #334155;
  cursor: pointer;
}

.visibility-tree__row input {
  flex: 0 0 auto;
  margin: 0;
  accent-color: #2563eb;
}

.visibility-tree__row label > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.visibility-tree__row code {
  color: #94a3b8;
  font-size: 11px;
  font-weight: 400;
}

.visibility-tree__row input:disabled + span {
  color: #94a3b8;
}

.visibility-tree__row .is-hidden {
  flex: 0 0 auto;
  color: #94a3b8;
  font-size: 11px;
}
</style>
