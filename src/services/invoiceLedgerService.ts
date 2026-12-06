import { InvoiceLedgerRecord, InvoiceRecord } from '../types/domain';

/**
 * Generate a collision-free unique ticket ID in the form `PJ-YYYYMMDD-XXXX`.
 */
export function generateUniqueTicketId(
  existingTicketIds: Set<string>,
  dateHint?: string
): string {
  const cleanDate = (dateHint || new Date().toISOString().slice(0, 10)).replace(/[^0-9]/g, '');
  const stamp = cleanDate.length >= 8 ? cleanDate.slice(0, 8) : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const prefix = `PJ-${stamp}-`;

  let seq = 1;
  for (const id of existingTicketIds) {
    if (id.startsWith(prefix)) {
      const tail = Number(id.slice(prefix.length));
      if (Number.isFinite(tail) && tail >= seq) {
        seq = tail + 1;
      }
    }
  }

  let candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  while (existingTicketIds.has(candidate)) {
    seq += 1;
    candidate = `${prefix}${String(seq).padStart(4, '0')}`;
  }
  existingTicketIds.add(candidate);
  return candidate;
}

/**
 * Convert an InvoiceRecord into an InvoiceLedgerRecord without retaining any original binary/image files or raw OCR dumps.
 */
export function toInvoiceLedgerRecord(
  inv: InvoiceRecord,
  options: {
    existingTicketIds: Set<string>;
    existingRecord?: InvoiceLedgerRecord;
    tripName?: string;
    claimId?: string;
    claimNo?: string;
  }
): InvoiceLedgerRecord {
  const { existingTicketIds, existingRecord, tripName, claimId, claimNo } = options;

  let ticketId = inv.ticketId || existingRecord?.ticketId;
  if (!ticketId) {
    const dHint = String(
      inv.fields.departDate || inv.fields.checkInDate || inv.fields.issueDate || inv.createdAt.slice(0, 10)
    );
    ticketId = generateUniqueTicketId(existingTicketIds, dHint);
  } else {
    existingTicketIds.add(ticketId);
  }

  return {
    id: inv.id,
    ticketId,
    fileName: inv.fileName,
    fileType: inv.fileType,
    typeKey: inv.typeKey,
    expenseCategory: inv.expenseCategory,
    expenseCategoryLabel: inv.expenseCategoryLabel,
    confidence: inv.confidence,
    needsReview: inv.needsReview,
    fields: { ...inv.fields },
    direction: inv.direction ?? existingRecord?.direction ?? '',
    normalizedCity: inv.normalizedCity ?? existingRecord?.normalizedCity ?? '',
    validationIssues: [...(inv.validationIssues || [])],
    tripId: inv.tripId ?? existingRecord?.tripId,
    tripName: tripName ?? existingRecord?.tripName,
    claimId: claimId ?? existingRecord?.claimId,
    claimNo: claimNo ?? existingRecord?.claimNo,
    createdAt: existingRecord?.createdAt || inv.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Convert numeric RMB amount to authentic Chinese uppercase currency wording for VAT invoice reconstruction.
 */
export function numberToChineseRmb(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '零元整';
  const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
  const radices = ['', '拾', '佰', '仟'];
  const bigRadices = ['', '万', '亿'];
  const decimals = ['角', '分'];

  const fixed = amount.toFixed(2);
  const [intStr, decStr] = fixed.split('.');
  let out = '';

  if (Number(intStr) > 0) {
    let zeroCount = 0;
    const intLen = intStr.length;
    for (let i = 0; i < intLen; i++) {
      const p = intLen - i - 1;
      const d = Number(intStr[i]);
      const quotient = Math.floor(p / 4);
      const modulus = p % 4;
      if (d === 0) {
        zeroCount++;
      } else {
        if (zeroCount > 0) out += digits[0];
        zeroCount = 0;
        out += digits[d] + radices[modulus];
      }
      if (modulus === 0 && zeroCount < 4) {
        out += bigRadices[quotient];
      }
    }
    out += '元';
  }

  const jiao = Number(decStr[0]);
  const fen = Number(decStr[1]);
  if (jiao === 0 && fen === 0) {
    out = out ? `${out}整` : '零元整';
  } else {
    if (!out) {
      // < 1 yuan
    }
    if (jiao > 0) {
      out += digits[jiao] + decimals[0];
    } else if (out && fen > 0) {
      out += '零';
    }
    if (fen > 0) {
      out += digits[fen] + decimals[1];
    }
  }

  return out;
}
