import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { LayoutGrid, Plus, Trash2, ArrowLeft, ArrowRight, RotateCcw, AlertCircle, CheckCircle2, Paperclip, Upload, FileText, Check, ShieldCheck, CheckCircle, Clock, Edit2, X, Eye, Package, Printer, Search, Settings, Save, Sparkles, ChevronDown, Users } from 'lucide-react';
import api from '../api';
import { useLiveSync } from '../utils/liveSync';
import { useAuth } from '../context/AuthContext';
import { getAllEmployeeNames, getStaticEmployeeNames } from '../utils/employeeList';
import StageAttachmentField from '../components/StageAttachmentField';
import {
  getBatchKey,
  getStageAttachmentList,
  buildStageAttachmentPatch,
} from '../utils/stageAttachments';
import './OrderManagement.css';

const formatDefaultDeliveryAddress = (d) => {
  if (!d) return '';
  const statePin = [d.state, d.pincode].filter(Boolean).join(' ');
  return [d.companyAddress, statePin].filter(Boolean).join(', ');
};

const getResolvedDeliveryAddress = (d) =>
  d?.completeDeliveryPendingData?.deliveryAddress || formatDefaultDeliveryAddress(d);

const buildDeliveryPendingStageData = (sf) => ({
  deliveryAddress: String(sf.completeDeliveryAddress || '').trim(),
  courierName: String(sf.completeCourierName || '').trim(),
  trackingNumber: String(sf.completeTrackingNumber || '').trim(),
  dispatchDate: sf.completeDispatchDate || '',
  driverPhone: String(sf.completeDriverPhone || '').trim(),
  dispatchComplete: true,
  note: sf.note,
});

const buildDeliveredStageData = (sf) => ({
  deliveredDate: sf.completeDeliveryDate || new Date().toISOString().split('T')[0],
  receivedBy: String(sf.completeReceivedBy || '').trim(),
  recipientContact: String(sf.completeRecipientPhone || '').trim(),
  podNumber: String(sf.completePodNumber || '').trim(),
  deliveryVerified: true,
  note: sf.note,
});

const FULL_ORDER_STAGES = [
  'New',
  'Review',
  'DTF Pending',
  'Stock',
  'Printing',
  'Quality Check',
  'Packaging',
  'Delivery Pending',
  'Delivery'
];

const SAMPLE_STAGES = [
  'Review',
  'DTF Pending',
  'Stock',
  'Printing',
  'Ready to Pick Up',
  'Staging Room',
  'Customer Approval Awaiting'
];

const EMBROIDERY_SAMPLE_STAGES = [
  'Review',
  'Pending Dispatch',
  'Stock Dispatch',
  'Vendor Received',
  'Received at Staging Room',
  'Ready to Deliver',
  'Delivered',
  'Customer Support'
];

const INDIAN_STATES = [
  'ANDAMAN AND NICOBAR ISLANDS',
  'ANDHRA PRADESH',
  'ARUNACHAL PRADESH',
  'ASSAM',
  'BIHAR',
  'CHANDIGARH',
  'CHHATTISGARH',
  'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'DELHI',
  'GOA',
  'GUJARAT',
  'HARYANA',
  'HIMACHAL PRADESH',
  'JAMMU AND KASHMIR',
  'JHARKHAND',
  'KARNATAKA',
  'KERALA',
  'LADAKH',
  'LAKSHADWEEP',
  'MADHYA PRADESH',
  'MAHARASHTRA',
  'MANIPUR',
  'MEGHALAYA',
  'MIZORAM',
  'NAGALAND',
  'ODISHA',
  'PUDUCHERRY',
  'PUNJAB',
  'RAJASTHAN',
  'SIKKIM',
  'TAMIL NADU',
  'TELANGANA',
  'TRIPURA',
  'UTTAR PRADESH',
  'UTTARAKHAND',
  'WEST BENGAL'
];

const PARTIAL_STAGES = [
  'Review',
  'DTF Pending',
  'Stock',
  'Printing',
  'Quality Check',
  'Packaging',
  'Staging Room',
  'Payment Confirmation'
];

const COMPLETE_STAGES = [
  'Review',
  'Stock',
  'Printing',
  'Quality Check',
  'Packaging',
  'Staging Room',
  'Delivery Pending',
  'Delivered',
  'Customer Support'
];

const ORDER_DEFINITIONS = [
  { label: 'Sample', slug: 'sample' },
  { label: 'Partial', slug: 'partial' },
  { label: 'Complete', slug: 'complete' }
];

const SUB_STAGES_BY_ORDER_STAGE = {
  sample: [
    'Review',
    'DTF Pending',
    'Stock',
    'Printing',
    'Ready to Pick Up',
    'Staging Room',
    'Customer Approval Awaiting'
  ],
  partial: [
    'Review',
    'DTF Pending',
    'Stock',
    'Printing',
    'Quality Check',
    'Packaging',
    'Staging Room',
    'Payment Confirmation'
  ],
  complete: [
    'Review',
    'Stock',
    'Printing',
    'Quality Check',
    'Packaging',
    'Staging Room',
    'Delivery Pending',
    'Delivered',
    'Customer Support'
  ]
};

const SUB_STAGE_OPTIONS_BY_ORDER_STAGE = {
  sample: [
    { label: 'Review', slug: 'order' },
    { label: 'DTF Pending', slug: 'dtf-pending' },
    { label: 'Stock', slug: 'stock' },
    { label: 'Printing', slug: 'printing' },
    { label: 'Ready to Pick Up', slug: 'ready-to-pick-up' },
    { label: 'Staging Room', slug: 'staging-room' },
    { label: 'Customer Approval Awaiting', slug: 'customer-approval-awaiting' },
  ],
  partial: [
    { label: 'Review', slug: 'order' },
    { label: 'DTF Pending', slug: 'dtf-pending' },
    { label: 'Stock', slug: 'stock' },
    { label: 'Printing', slug: 'printing' },
    { label: 'Quality Check', slug: 'quality-check' },
    { label: 'Packaging', slug: 'packaging' },
    { label: 'Staging Room', slug: 'staging-room' },
    { label: 'Payment Confirmation', slug: 'payment-confirmation' },
  ],
  complete: [
    { label: 'Review', slug: 'order' },
    { label: 'Stock', slug: 'stock' },
    { label: 'Printing', slug: 'printing' },
    { label: 'Quality Check', slug: 'quality-check' },
    { label: 'Packaging', slug: 'packaging' },
    { label: 'Staging Room', slug: 'staging-room' },
    { label: 'Delivery Pending', slug: 'delivery-pending' },
    { label: 'Delivered', slug: 'delivered' },
    { label: 'Customer Support', slug: 'customer-support' },
  ],
};

const MAJOR_STAGES_ORDER = ['sample', 'partial', 'complete'];

const isOrderEmbroidery = (order) => {
  if (!order) return false;
  if (String(order.printingType || '').toLowerCase().trim() === 'embroidery') return true;
  if (Array.isArray(order.items) && order.items.some((it) => String(it?.printingType || '').toLowerCase().trim() === 'embroidery')) return true;
  return false;
};

const getLeadStageInfo = (item, targetStage, targetSubStage, targetWorkflow = 'dtf') => {
  const normTargetStage = (targetStage || '').toLowerCase().trim();
  const normTargetSub = (targetSubStage || '').toLowerCase().trim().replace(/\s+/g, '-');
  const isEmb = isOrderEmbroidery(item);

  // If viewing Embroidery workflow
  if (targetWorkflow === 'embroidery') {
    if (!isEmb) return { matches: false, status: 'none', isCompleted: false };
    if (normTargetSub === 'all') {
      const isLead = (item.query || '').toLowerCase().trim() === 'lead';
      if (isLead) return { matches: false, status: 'none', isCompleted: false };
      const rawSub = (item.subStage || 'order').toLowerCase().trim();
      const isItemCompleted = Boolean(item.isCompleted || item.approvalStatus === 'Completed');
      const isItemApproved =
        isItemCompleted ||
        item.leadApproval?.status === 'Approved' ||
        item.approvalStatus === 'Approved' ||
        (rawSub !== 'order' && rawSub !== 'new' && rawSub !== 'leads');
      return {
        matches: true,
        status: isItemCompleted ? 'approved' : isItemApproved ? 'approved' : 'pending',
        isCompleted: isItemCompleted,
      };
    }
    if (normTargetSub === 'leads' || normTargetSub === 'new') {
      const isLead = (item.query || '').toLowerCase().trim() === 'lead';
      return { matches: isLead, status: 'in_progress', isCompleted: false };
    }
    if ((item.query || '').toLowerCase().trim() === 'lead') {
      return { matches: false, status: 'none', isCompleted: false };
    }
    if (normTargetSub === 'order') {
      const rawSub = (item.subStage || 'order').toLowerCase().trim();
      const isOrder = rawSub === 'order' || rawSub === 'new' || rawSub === 'leads' || !rawSub;
      return { matches: isOrder, status: item.approvalStatus === 'Approved' ? 'approved' : 'in_progress', isCompleted: item.approvalStatus === 'Approved' };
    }
    if (normTargetSub === 'pending-dispatch') {
      return { matches: (item.subStage || '').toLowerCase().trim() === 'pending-dispatch', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'stock-dispatch') {
      return { matches: (item.subStage || '').toLowerCase().trim() === 'stock-dispatch', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'vendor-received') {
      return { matches: (item.subStage || '').toLowerCase().trim() === 'vendor-received', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'received-at-staging-room' || normTargetSub === 'vendor-dispatch-at-staging-room' || normTargetSub === 'staging-room' || normTargetSub === 'vendor-dispatch') {
      const rawSub = (item.subStage || '').toLowerCase().trim();
      return { matches: rawSub === 'received-at-staging-room' || rawSub === 'vendor-dispatch-at-staging-room' || rawSub === 'staging-room' || rawSub === 'vendor-dispatch', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'delivery-pending') {
      return { matches: (item.subStage || '').toLowerCase().trim() === 'delivery-pending', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'delivered') {
      return { matches: (item.subStage || '').toLowerCase().trim() === 'delivered', status: 'in_progress', isCompleted: false };
    }
    if (normTargetSub === 'customer-support') {
      const isAtSupport = (item.subStage || '').toLowerCase().trim() === 'customer-support';
      if (!isAtSupport) return { matches: false, status: 'none', isCompleted: false };
      const isDone = Boolean(item.isCompleted || item.approvalStatus === 'Completed' || item.completeCustomerSupportData?.orderFulfilled);
      return { matches: true, status: isDone ? 'approved' : 'in_progress', isCompleted: isDone };
    }
    return { matches: true, status: 'in_progress', isCompleted: false };
  }

  const rawItemStage = (item.orderStage || 'sample').toLowerCase().trim();
  const itemStage = ['sample', 'partial', 'complete'].includes(rawItemStage) ? rawItemStage : 'sample';

  const rawItemSub = (item.subStage || 'order').toLowerCase().trim();
  let itemSub = rawItemSub.replace(/\s+/g, '-');
  if (itemSub === 'new' || itemSub === 'leads' || !itemSub) {
    itemSub = 'order';
  } else if (itemSub === 'dtf' || itemSub === 'dtf-pending-workspace') {
    itemSub = 'dtf-pending';
  } else if (itemSub === 'payment-status' || itemSub === 'payment_status') {
    itemSub = 'payment-confirmation';
  }

  // Embroidery orders are strictly excluded from all DTF views (All, Sample, Partial, Complete, Customer Support, Completed Orders)
  if (isEmb) {
    if ((normTargetSub === 'leads' || normTargetSub === 'new' || normTargetSub === 'create-lead') && (item.query || '').toLowerCase().trim() === 'lead') {
      return { matches: true, status: 'in_progress', isCompleted: false };
    }
    return { matches: false, status: 'none', isCompleted: false };
  }

  // 1. Dedicated handling for Customer Support (/order/customer-support or /order/complete/customer-support)
  // Customer Support only holds orders pending Customer Support approval (not completed ones).
  if (normTargetSub === 'customer-support') {
    const isAtSupport = itemStage === 'complete' && itemSub === 'customer-support';
    const isAlreadyCompleted = Boolean(
      item.isCompleted ||
      item.approvalStatus === 'Completed' ||
      item.completeCustomerSupportData?.orderFulfilled
    );
    if (!isAtSupport || isAlreadyCompleted) return { matches: false, status: 'none', isCompleted: false };
    return { matches: true, status: 'in_progress', isCompleted: false };
  }

  // Dedicated handling for Completed Orders (/order/completed-orders) — DTF orders only, newly completed from Customer Support
  if (normTargetSub === 'completed-orders') {
    const isNewlyCompletedDtf =
      !isEmb &&
      itemStage === 'complete' &&
      itemSub === 'completed-orders' &&
      Boolean(item.isCompleted || item.approvalStatus === 'Completed');
    if (!isNewlyCompletedDtf) return { matches: false, status: 'none', isCompleted: false };
    return { matches: true, status: 'approved', isCompleted: true };
  }

  // If viewing Leads tab
  if (normTargetSub === 'leads' || normTargetSub === 'new' || normTargetSub === 'create-lead') {
    const isLead = (item.query || '').toLowerCase().trim() === 'lead';
    return { matches: isLead, status: 'in_progress', isCompleted: false };
  }

  // If viewing All tab (/order/all or /order/sample/all, /order/partial/all, /order/complete/all)
  if (normTargetSub === 'all') {
    const isLead = (item.query || '').toLowerCase().trim() === 'lead';
    // DTF -> All should never have leads (query === 'lead')
    if (isLead) return { matches: false, status: 'none', isCompleted: false };

    // DTF -> All: show all orders across all stages (sample, partial, complete) regardless of substage
    const isOrderFromAnyStage =
      (item.query || '').toLowerCase().trim() === 'order' ||
      ['sample', 'partial', 'complete'].includes(itemStage) ||
      Boolean(item.orderId);

    if (!normTargetStage) {
      if (isOrderFromAnyStage) {
        let isItemApproved = false;
        if (itemStage === 'sample') {
          isItemApproved = item.leadApproval?.status === 'Approved' || item.approvalStatus === 'Approved' || (itemSub !== 'order' && itemSub !== 'new');
        } else {
          isItemApproved = item.approvalStatus === 'Approved' || (itemSub !== 'order' && itemSub !== 'new');
        }
        return {
          matches: true,
          status: isItemApproved ? 'approved' : 'pending',
          isCompleted: Boolean(item.isCompleted || item.approvalStatus === 'Completed' || itemSub === 'delivered' || itemSub === 'customer-support' || itemSub === 'completed-orders'),
        };
      }
      return { matches: false, status: 'none', isCompleted: false };
    }
    if (normTargetStage === 'sample') {
      if (itemStage === 'sample' && isOrderFromAnyStage) {
        return { matches: true, status: 'in_progress', isCompleted: false };
      }
      return { matches: false, status: 'none', isCompleted: false };
    }
    if (itemStage === normTargetStage && isOrderFromAnyStage) {
      return { matches: true, status: 'in_progress', isCompleted: false };
    }
    return { matches: false, status: 'none', isCompleted: false };
  }

  // Exclude pure leads (query === 'lead') from appearing in order stage views
  if ((item.query || '').toLowerCase().trim() === 'lead') {
    return { matches: false, status: 'none', isCompleted: false };
  }

  // If no target stage specified, match all
  if (!normTargetStage) {
    return { matches: true, status: 'in_progress', isCompleted: false };
  }

  // 2. Strict Stage & Sub-Stage matching: only show order in its exact current stage and sub-stage
  const stageMatches = itemStage === normTargetStage;
  const isCoordTotal = (normTargetStage === 'sample' || normTargetStage === 'partial' || normTargetStage === 'complete') && normTargetSub === 'coord-total';
  const isProductionPick = normTargetSub === 'ready-to-pick-production' || normTargetSub === 'ready-to-pick-prod';
  const isPrintingPick = normTargetSub === 'ready-to-pick-printing';
  const isProdReady =
    (item.productionTaskStage === 'completed' || item.productionApproval?.status === 'Approved');
  const isPrintingReady =
    Boolean(
      itemSub === 'ready-to-pick-printing' ||
      ((itemSub === 'printing' || itemSub === 'quality-check') &&
        (item.printingStageData?.printingStatus === 'Complete' ||
          item.partialPrintingStatus === 'Complete' ||
          item.completePrintingStatus === 'Complete'))
    );

  const isSampleOrPartialAlreadyPastPrePrinting =
    (itemStage === 'sample' && ['printing', 'ready-to-pick-up', 'staging-room', 'staging-ground', 'customer-approval-awaiting', 'pending-dispatch', 'stock-dispatch', 'vendor-received', 'received-at-staging-room', 'vendor-dispatch-at-staging-room', 'vendor-dispatch', 'delivery-pending', 'delivered', 'customer-support'].includes(itemSub)) ||
    (itemStage === 'partial' && ['printing', 'quality-check', 'packaging', 'ready-to-pick-up', 'staging-room', 'staging-ground', 'payment-confirmation'].includes(itemSub)) ||
    (itemStage === 'complete' && ['printing', 'quality-check', 'packaging', 'ready-to-pick-up', 'staging-room', 'staging-ground', 'delivery-pending', 'delivered', 'customer-support'].includes(itemSub));

  if (isCoordTotal) {
    if (!stageMatches || (isEmb && normTargetStage !== 'sample')) return { matches: false, status: 'none', isCompleted: false };
    const stTask = (item.stockTaskStage || '').toLowerCase().trim();
    const prTask = (item.productionTaskStage || '').toLowerCase().trim();
    const hasPendingCoordHandover =
      stTask === 'ready_to_pick' ||
      (!isSampleOrPartialAlreadyPastPrePrinting && stTask === 'completed' && item.stockApproval?.status === 'Approved' && !item.stockHandoverComplete) ||
      (!isEmb && normTargetStage !== 'complete' && !isSampleOrPartialAlreadyPastPrePrinting && (prTask === 'completed' || item.productionApproval?.status === 'Approved') && !item.productionHandoverComplete) ||
      (!isEmb && itemSub === 'ready-to-pick-up' && !item.printingHandoverComplete);
    return { matches: hasPendingCoordHandover, status: 'in_progress', isCompleted: false };
  }

  const subStageMatches =
    isProductionPick
      ? (normTargetStage === 'complete'
        ? false
        : ((normTargetStage === 'sample' || normTargetStage === 'partial') ? (!isEmb && !isSampleOrPartialAlreadyPastPrePrinting && isProdReady && !item.productionHandoverComplete) : (isProdReady && !item.productionHandoverComplete)))
      : isPrintingPick
        ? (isPrintingReady && !item.printingHandoverComplete)
        : ((normTargetStage === 'sample' || normTargetStage === 'partial' || normTargetStage === 'complete') && normTargetSub === 'ready-to-pick-up')
          ? (itemSub === 'ready-to-pick-up' && !item.printingHandoverComplete)
          : (itemSub === normTargetSub ||
            (normTargetStage === 'complete' && normTargetSub === 'stock' && itemSub === 'dtf-pending') ||
            ((itemSub === 'staging-room' || itemSub === 'staging-ground') &&
              (normTargetSub === 'staging-room' || normTargetSub === 'staging-ground')) ||
            ((normTargetSub === 'ready-to-pick' || normTargetSub === 'ready-to-pickup') &&
              (itemSub === 'ready-to-pick' || itemSub === 'ready-to-pickup' || (item.stockTaskStage === 'ready_to_pick' && itemSub === 'stock') || (item.stockTaskStage === 'completed' && item.productionTaskStage === 'completed' && !item.stockHandoverComplete && itemSub !== 'printing'))));

  if (!stageMatches || !subStageMatches) {
    return { matches: false, status: 'none', isCompleted: false };
  }

  // 3. Determine status ('approved' vs 'in_progress') within this stage/sub-stage
  let isApprovedAtThisStage = false;

  if (isProductionPick) {
    isApprovedAtThisStage = Boolean(item.productionHandoverComplete);
  } else if (isPrintingPick) {
    isApprovedAtThisStage = Boolean(item.printingHandoverComplete);
  } else if (normTargetStage === 'sample') {
    if (normTargetSub === 'order' || normTargetSub === 'new' || normTargetSub === 'leads') {
      isApprovedAtThisStage = item.leadApproval?.status === 'Approved' || item.approvalStatus === 'Approved';
    } else if (normTargetSub === 'dtf-pending') {
      isApprovedAtThisStage = item.productionApproval?.status === 'Approved';
    } else if (normTargetSub === 'stock') {
      isApprovedAtThisStage = item.stockApproval?.status === 'Approved';
    } else if (normTargetSub === 'ready-to-pick' || normTargetSub === 'ready-to-pickup') {
      isApprovedAtThisStage = Boolean(item.stockHandoverComplete || item.sampleReadyToPickData?.stockHandoverComplete || ['printing', 'ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'].includes(itemSub));
    } else if (normTargetSub === 'printing') {
      isApprovedAtThisStage = item.printingStageData?.printingStatus === 'Complete';
    } else if (normTargetSub === 'ready-to-pick-up') {
      isApprovedAtThisStage = Boolean(item.sampleReadyToPickUpData?.verifiedPickupCount || item.sampleReadyToPickUpData?.readyToPickupCount);
    } else if (normTargetSub === 'staging-ground' || normTargetSub === 'staging-room') {
      isApprovedAtThisStage = Boolean(item.sampleStagingGroundData?.orderRequirementMatch);
    } else if (normTargetSub === 'customer-approval-awaiting') {
      isApprovedAtThisStage = Boolean(item.customerApprovalData?.customerApproved);
    }
  } else if (normTargetStage === 'partial') {
    if (normTargetSub === 'order' || normTargetSub === 'new' || normTargetSub === 'leads') {
      isApprovedAtThisStage = item.approvalStatus === 'Approved';
    } else if (normTargetSub === 'dtf-pending') {
      isApprovedAtThisStage = item.productionApproval?.status === 'Approved';
    } else if (normTargetSub === 'stock') {
      isApprovedAtThisStage = item.stockApproval?.status === 'Approved';
    } else if (normTargetSub === 'ready-to-pick-up' || normTargetSub === 'ready-to-pick' || normTargetSub === 'ready-to-pickup') {
      isApprovedAtThisStage = Boolean(item.partialReadyToPickUpData?.verifiedPickupCount || item.partialReadyToPickUpData?.readyToPickupCount);
    } else if (normTargetSub === 'printing') {
      isApprovedAtThisStage = item.partialPrintingData?.printingStatus === 'Complete';
    } else if (normTargetSub === 'quality-check') {
      isApprovedAtThisStage = Boolean(item.partialQualityCheckData?.passedCount);
    } else if (normTargetSub === 'packaging') {
      isApprovedAtThisStage = Boolean(item.partialPackagingData?.packedCount);
    } else if (normTargetSub === 'staging-room' || normTargetSub === 'staging-ground') {
      isApprovedAtThisStage = Boolean(item.partialStagingRoomData?.dispatchReady);
    } else if (normTargetSub === 'payment-confirmation') {
      isApprovedAtThisStage = Boolean(item.partialPaymentConfirmationData?.paymentVerified);
    }
  } else if (normTargetStage === 'complete') {
    if (normTargetSub === 'order' || normTargetSub === 'new' || normTargetSub === 'leads') {
      isApprovedAtThisStage = item.approvalStatus === 'Approved';
    } else if (normTargetSub === 'dtf-pending') {
      isApprovedAtThisStage = item.productionApproval?.status === 'Approved';
    } else if (normTargetSub === 'stock') {
      isApprovedAtThisStage = item.stockApproval?.status === 'Approved';
    } else if (normTargetSub === 'ready-to-pick-up' || normTargetSub === 'ready-to-pick' || normTargetSub === 'ready-to-pickup') {
      isApprovedAtThisStage = Boolean(item.printingHandoverComplete || item.completeReadyToPickUpData?.verifiedPickupCount || item.completeReadyToPickUpData?.readyToPickupCount);
    } else if (normTargetSub === 'printing') {
      isApprovedAtThisStage = item.completePrintingData?.printingStatus === 'Complete';
    } else if (normTargetSub === 'quality-check') {
      isApprovedAtThisStage = Boolean(item.completeQualityCheckData?.passedCount);
    } else if (normTargetSub === 'packaging') {
      isApprovedAtThisStage = Boolean(item.completePackagingData?.totalUnitsPacked);
    } else if (normTargetSub === 'staging-room' || normTargetSub === 'staging-ground') {
      isApprovedAtThisStage = Boolean(item.completeStagingRoomData?.dispatchReady || item.completeStagingRoomData?.stagedRackNumber);
    } else if (normTargetSub === 'delivery-pending') {
      isApprovedAtThisStage = Boolean(item.completeDeliveryPendingData?.trackingNumber);
    } else if (normTargetSub === 'delivered') {
      isApprovedAtThisStage = Boolean(item.completeDeliveredData?.deliveredDate);
    } else if (normTargetSub === 'customer-support') {
      isApprovedAtThisStage = Boolean(item.completeCustomerSupportData?.clientRating || item.isCompleted || item.approvalStatus === 'Completed');
    }
  }

  return {
    matches: true,
    status: isApprovedAtThisStage ? 'approved' : (normTargetSub === 'order' || normTargetSub === 'new' || normTargetSub === 'leads' ? 'pending' : 'in_progress'),
    isCompleted: isApprovedAtThisStage,
  };
};

const STAGE_ROUTE_MAP = {
  '/order/all': 'All',
  '/order/create-lead': 'New',
  '/order/leads': 'New',
  '/order/order': 'Review',
  '/order/dtf-pending': 'DTF Pending',
  '/order/stock': 'Stock',
  '/order/printing': 'Printing',
  '/order/quality-check': 'Quality Check',
  '/order/packaging': 'Packaging',
  '/order/delivery-pending': 'Delivery Pending',
  '/order/delivery': 'Delivery',
  '/order/customer-support': 'Customer Support',
  '/order/completed-orders': 'Completed Orders',

  // Sample child routes
  '/order/sample': 'Review',
  '/order/sample/all': 'All',
  '/order/sample/leads': 'Review',
  '/order/sample/order': 'Review',
  '/order/sample/dtf-pending': 'DTF Pending',
  '/order/sample/stock': 'Stock',
  '/order/sample/ready-to-pick': 'From Stock',
  '/order/sample/ready-to-pickup': 'From Stock',
  '/order/sample/ready-to-pick-production': 'From Production Staging Room to Printing',
  '/order/sample/coord-total': 'Total Pick Ups (Sample)',
  '/order/sample/printing': 'Printing',
  '/order/sample/ready-to-pick-up': 'From Printing',
  '/order/sample/staging-room': 'Staging Room',
  '/order/sample/staging-ground': 'Staging Room',
  '/order/sample/customer-approval-awaiting': 'Customer Approval Awaiting',

  // Partial child routes
  '/order/partial': 'Review',
  '/order/partial/all': 'All',
  '/order/partial/leads': 'Review',
  '/order/partial/order': 'Review',
  '/order/partial/dtf-pending': 'DTF Pending',
  '/order/partial/stock': 'Stock',
  '/order/partial/ready-to-pick': 'From Stock',
  '/order/partial/ready-to-pickup': 'From Stock',
  '/order/partial/ready-to-pick-production': 'From Production Staging Room to Printing',
  '/order/partial/coord-total': 'Total Pick Ups (Partial)',
  '/order/partial/printing': 'Printing',
  '/order/partial/ready-to-pick-printing': 'From Printing',
  '/order/partial/quality-check': 'Quality Check',
  '/order/partial/packaging': 'Packaging',
  '/order/partial/ready-to-pick-up': 'From Packaging to Staging Room',
  '/order/partial/staging-room': 'Staging Room',
  '/order/partial/payment-confirmation': 'Payment Confirmation',

  // Complete child routes
  '/order/complete': 'Review',
  '/order/complete/all': 'All',
  '/order/complete/leads': 'Review',
  '/order/complete/order': 'Review',
  '/order/complete/dtf-pending': 'Stock',
  '/order/complete/stock': 'Stock',
  '/order/complete/ready-to-pick': 'From Stock',
  '/order/complete/ready-to-pickup': 'From Stock',
  '/order/complete/ready-to-pick-production': 'From Production Staging Room to Printing',
  '/order/complete/coord-total': 'Total Pick Ups (Complete)',
  '/order/complete/printing': 'Printing',
  '/order/complete/ready-to-pick-printing': 'From Printing',
  '/order/complete/quality-check': 'Quality Check',
  '/order/complete/packaging': 'Packaging',
  '/order/complete/ready-to-pick-up': 'From Packaging to Ready to Deliver',
  '/order/complete/staging-room': 'Staging Room',
  '/order/complete/delivery-pending': 'Ready to Deliver',
  '/order/complete/delivered': 'Delivered',
  '/order/complete/customer-support': 'Customer Support',

  // Embroidery child routes
  '/order/embroidery/all': 'All',
  '/order/embroidery/leads': 'Leads',
  '/order/embroidery/sample/all': 'All',
  '/order/embroidery/sample/order': 'Review',
  '/order/embroidery/sample/pending-dispatch': 'Pending Dispatch',
  '/order/embroidery/sample/stock-dispatch': 'Stock Dispatch',
  '/order/embroidery/sample/vendor-received': 'Vendor Received',
  '/order/embroidery/sample/received-at-staging-room': 'Received at Staging Room',
  '/order/embroidery/sample/vendor-dispatch-at-staging-room': 'Received at Staging Room',
  '/order/embroidery/sample/vendor-dispatch': 'Received at Staging Room',
  '/order/embroidery/sample/staging-room': 'Received at Staging Room',
  '/order/embroidery/sample/delivery-pending': 'Ready to Deliver',
  '/order/embroidery/sample/delivered': 'Delivered',
  '/order/embroidery/sample/customer-support': 'Customer Support',
};

const getDefaultDeliveryDate = () => {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatOrderCreatedOn = (item) => {
  const val = item?.createdOn || item?.createdAt;
  if (!val) return '—';
  try {
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
      const [y, m, d] = val.trim().split('-');
      return `${d}-${m}-${y}`;
    }
    const d = new Date(val);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    }
  } catch (_) { }
  return String(val);
};

function OrderManagement() {
  const { currentUser, profiles } = useAuth();
  const [employeeList, setEmployeeList] = useState([]);
  const [empSearchOpen, setEmpSearchOpen] = useState(false);
  const [empSearchTerm, setEmpSearchTerm] = useState('');
  const empDropdownRef = useRef(null);
  const [backupSearchOpen, setBackupSearchOpen] = useState(false);
  const [backupSearchTerm, setBackupSearchTerm] = useState('');
  const backupDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (empDropdownRef.current && !empDropdownRef.current.contains(e.target)) {
        setEmpSearchOpen(false);
      }
      if (backupDropdownRef.current && !backupDropdownRef.current.contains(e.target)) {
        setBackupSearchOpen(false);
      }
    };
    if (empSearchOpen || backupSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [empSearchOpen, backupSearchOpen]);

  useEffect(() => {
    let isMounted = true;
    const refreshEmployees = () => {
      getAllEmployeeNames(profiles).then((names) => {
        if (isMounted && names && names.length > 0) {
          setEmployeeList(names);
        }
      });
    };
    refreshEmployees();
    window.addEventListener('focus', refreshEmployees);
    return () => {
      isMounted = false;
      window.removeEventListener('focus', refreshEmployees);
    };
  }, [profiles]);
  const isAdmin = currentUser?.id === 'admin' || currentUser?.role === 'CEO' || (currentUser?.name || '').toLowerCase().startsWith('adam');
  const isCEO = currentUser?.role === 'CEO' || currentUser?.id === 'admin' || (currentUser?.name || '').toLowerCase().startsWith('adam');

  const [selectedOverviewEmployee, setSelectedOverviewEmployee] = useState(() => {
    try {
      return sessionStorage.getItem('selected_overview_employee') || 'all';
    } catch (_) {
      return 'all';
    }
  });
  const [isOverviewDropdownOpen, setIsOverviewDropdownOpen] = useState(false);
  const [overviewDropdownSearch, setOverviewDropdownSearch] = useState('');
  const overviewDropdownRef = useRef(null);

  useEffect(() => {
    try {
      if (selectedOverviewEmployee) {
        sessionStorage.setItem('selected_overview_employee', selectedOverviewEmployee);
      }
    } catch (_) { }
  }, [selectedOverviewEmployee]);

  useEffect(() => {
    const handleClickOutsideOverview = (e) => {
      if (overviewDropdownRef.current && !overviewDropdownRef.current.contains(e.target)) {
        setIsOverviewDropdownOpen(false);
      }
    };
    if (isOverviewDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutsideOverview);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutsideOverview);
    };
  }, [isOverviewDropdownOpen]);

  const filteredOverviewEmployees = useMemo(() => {
    const q = overviewDropdownSearch.toLowerCase().trim();
    const list = Array.isArray(employeeList) ? employeeList : [];
    if (!q) return list;
    return list.filter((name) => String(name || '').toLowerCase().includes(q));
  }, [employeeList, overviewDropdownSearch]);
  const isSales = currentUser?.role === 'Sales Executive' || currentUser?.id?.startsWith('sales');
  const isCoordinator =
    currentUser?.id === 'coordinator' ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes('coordinator')) ||
    Boolean(currentUser?.department && currentUser.department.toLowerCase().includes('coordinator'));
  const isLeadManager =
    currentUser?.id === 'lead_manager' ||
    Boolean(currentUser?.role && currentUser.role.toLowerCase().includes('lead manager'));
  const isLeadManagerOrAdmin = isLeadManager || currentUser?.id === 'admin';
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editId = searchParams.get('id');

  const [query, setQuery] = useState('lead');
  const [queryStatus, setQueryStatus] = useState('');
  const [orderApprovalData, setOrderApprovalData] = useState(null);

  const isOrderQuery = ((orderApprovalData?.query || query || 'order').toLowerCase().trim() === 'order');

  const isApprovalReview = Boolean(
    editId &&
    isOrderQuery &&
    !searchParams.get('from')?.includes('/completed-orders') &&
    (orderApprovalData?.subStage || '').toLowerCase().trim() !== 'completed-orders' && (
      isLeadManager ||
      searchParams.get('from')?.includes('/approvals') ||
      (isLeadManagerOrAdmin && searchParams.get('from')?.includes('/approvals'))
    )
  );

  const [leadManagerNote, setLeadManagerNote] = useState('');
  const [referModalOpen, setReferModalOpen] = useState(false);
  const [referBackReason, setReferBackReason] = useState('');
  const [submittingLeadAction, setSubmittingLeadAction] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');

  const pathParts = location.pathname.split('/').filter(Boolean);
  const rawSection = STAGE_ROUTE_MAP[location.pathname] || pathParts[pathParts.length - 1]?.replace(/-/g, ' ') || 'Order Management';
  const currentSection = (!isCoordinator && typeof rawSection === 'string' && (rawSection === 'From Stock' || rawSection === 'From Production' || rawSection === 'From Printing' || rawSection === 'From Packaging' || rawSection.includes('(From ')))
    ? (location.pathname.includes('ready-to-pick-up') ? 'Ready to Pick Up' : 'Ready to Pick')
    : rawSection;

  const formRef = useRef(null);
  const orderInfoRef = useRef(null);
  const fileInputRef = useRef(null);
  const logoDesignInputRef = useRef(null);
  const digitalDesignInputRef = useRef(null);
  const [previewImageModal, setPreviewImageModal] = useState(null);
  const openAttachmentPreview = (src, name) => {
    if (!src) return;
    setPreviewImageModal({ src, name: name || 'Image Preview' });
  };

  const isCustomerSupport = location.pathname === '/order/customer-support';

  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isEditing, setIsEditing] = useState(searchParams.get('edit') === 'true');
  const [items, setItems] = useState([]);
  const [isEditingItems, setIsEditingItems] = useState(false);
  const [itemsBackup, setItemsBackup] = useState([]);
  const [isSavingItems, setIsSavingItems] = useState(false);
  const [isFormSaving, setIsFormSaving] = useState(false);
  const isFormSavingRef = useRef(false);

  const [masterItems, setMasterItems] = useState([
    { name: 'T-Shirt' },
  ]);

  useEffect(() => {
    const loadMasterItems = () => {
      api.get('/api/items')
        .then((res) => {
          if (res.data?.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
            setMasterItems(res.data.data);
          }
        })
        .catch((err) => {
          console.warn('Could not fetch master items catalog, using fallback:', err.message);
        });
    };
    loadMasterItems();
    window.addEventListener('focus', loadMasterItems);
    return () => window.removeEventListener('focus', loadMasterItems);
  }, [location.pathname]);

  const [masterFabrics, setMasterFabrics] = useState([
    { name: 'Cotton' },
    { name: '100% Cotton' },
    { name: 'Polyester' },
    { name: 'Poly-Cotton' },
    { name: 'Dry-Fit' },
    { name: 'Lycra' },
    { name: 'Fleece' },
    { name: 'Denim' },
  ]);

  useEffect(() => {
    api.get('/api/fabrics')
      .then((res) => {
        if (res.data?.data && Array.isArray(res.data.data) && res.data.data.length > 0) {
          setMasterFabrics(res.data.data);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch master fabrics catalog, using fallback:', err.message);
      });
  }, []);

  const [selectedStage, setSelectedStage] = useState('New');
  const [orderStage, setOrderStage] = useState('sample');
  const [subStage, setSubStage] = useState('order');
  const [phoneTouched, setPhoneTouched] = useState(false);

  useEffect(() => {
    setIsEditing(searchParams.get('edit') === 'true');
  }, [searchParams]);

  let isReadOnly = isApprovalReview ? true : (isLeadManager || isCoordinator ? true : Boolean(editId && !isEditing));
  const isItemsReadOnly = isEditingItems ? false : isReadOnly;
  const canEditItemsAsManager = Boolean(editId && (isLeadManager || isApprovalReview || isAdmin));

  const [formData, setFormData] = useState({
    createdOn: new Date().toISOString().split('T')[0],
    backupEmployee: '',
    source: '',
    companyName: '',
    clientName: '',
    companyAddress: '',
    state: '',
    pincode: '',
    phoneNumber: '',
    repeatedOrder: 'No',
    scheduleDate: '',
    scheduleTime: '',
    additionalNote: '',
    orderId: '',
    logoDesign: '',
    logoDesignName: '',
    logoDesignFiles: [],
    digitalDesign: '',
    digitalDesignName: '',
    digitalDesignFiles: [],
    attachment: '',
    attachmentName: '',
    logoName: '',
    totalQuantity: '',
    totalAmount: '',
    gst: '',
    netAmount: '',
    advanceAmount: '',
    pendingAmount: '',
    deliveryDate: getDefaultDeliveryDate(),
    urgency: '',
    modeOfDelivery: '',
  });

  const [leadsList, setLeadsList] = useState(() => {
    try {
      const cached = sessionStorage.getItem("omission_cached_leads");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) { }
    return [];
  });

  const [isLeadsLoading, setIsLeadsLoading] = useState(() => {
    try {
      const cached = sessionStorage.getItem("omission_cached_leads");
      if (cached && JSON.parse(cached).length > 0) return false;
    } catch (_) { }
    return true;
  });
  const [orderReservations, setOrderReservations] = useState([]);

  useEffect(() => {
    const activeOrdId = (formData?.orderId || orderApprovalData?.orderId || '').trim();
    if (activeOrdId) {
      api.get(`/api/stock-room/reservations/order/${activeOrdId}`)
        .then((res) => {
          if (res.data?.success) {
            setOrderReservations(res.data.data || []);
          }
        })
        .catch(() => setOrderReservations([]));
    } else {
      setOrderReservations([]);
    }
  }, [formData?.orderId, orderApprovalData?.orderId]);

  const [loadingLeads, setLoadingLeads] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [executionActiveTab, setExecutionActiveTab] = useState('stage');

  useEffect(() => {
    setExecutionActiveTab('stage');
  }, [editId, location.pathname, location.search]);
  const [activeActivityTab, setActiveActivityTab] = useState('department');
  const [tableSearch, setTableSearch] = useState('');
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const columnSettingsRef = useRef(null);
  const [visibleColumns, setVisibleColumns] = useState({
    orderId: true,
    companyName: true,
    employeeName: true,
    createdOn: true,
    phoneNumber: true,
    orderStage: true,
    subStage: true,
    daysInStaging: true,
    stagingAlert: true,
    stageStatus: false,
    printingStatus: true,
    totalQuantity: true,
    clearanceStatus: false,
    query: false,
    clientName: false,
    companyAddress: false,
    state: false,
    pincode: false,
    source: false,
    repeatedOrder: false,
    additionalNote: false,
    logoName: false,
    totalAmount: false,
    gst: false,
    netAmount: false,
    advanceAmount: false,
    pendingAmount: false,
    urgency: false,
    deliveryDate: false,
    modeOfDelivery: false,
    items: false,
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (columnSettingsRef.current && !columnSettingsRef.current.contains(e.target)) {
        setShowColumnSettings(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [stageForm, setStageForm] = useState({
    // Sample
    stageStatus: 'Work in Progress',
    tshirtsOnHoldCount: '',
    logosOnHoldCount: '',
    stockSampleReceived: '',
    stockSampleNotReceivedCount: '',
    prodSampleReceived: '',
    prodSampleNotReceivedCount: '',
    logoReceived: '',
    logoNotReceivedCount: '',
    coordLogoCuttingAttachments: [],
    readyToPickUpAttachments: [],
    itemPrinted: 'yes',
    printedCount: 1,
    receivedCount: 1,
    readyToPickupCount: 1,
    printingSampleReceived: '',
    printingSampleNotReceivedCount: '',
    sampleRequirementMatch: true,
    stagingCount: 1,
    readyToPickSampleReceived: '',
    readyToPickSampleNotReceivedCount: '',
    rackNo: '',
    orderRequirementMatch: true,
    customerApproved: '',
    customerRequirementsMatch: true,
    paymentStatus: '',
    amountPaid: '',
    amountReceived: '',
    balanceRemaining: '',

    // Partial
    partialPrintingStatus: 'Complete',
    partialPrintedCount: 0,
    partialQcStitchingVerified: true,
    partialQcPrintCuringVerified: true,
    partialQcColorConsistencyVerified: true,
    partialQcPassedCount: 80,
    partialQcRejectedCount: 0,
    partialPackagingPolybagsVerified: true,
    partialPackagingBarcodesAffixed: true,
    partialPackedCount: 80,
    partialCartonCount: 2,
    partialStagingBayStaged: true,
    partialStagingCartonCountMatched: true,
    partialStagingRack: '',
    partialPaidFully: 'yes',
    partialInvoiceNo: '',
    partialPaymentMode: 'Bank Transfer',
    partialAmountReceived: 50000,
    partialBalanceRemaining: 0,

    // Complete
    completePrintingStatus: 'Complete',
    completePrintedCount: 100,
    completeQcAuditCompleted: true,
    completeQcZeroDefectSignoff: true,
    completeQcPassedCount: 100,
    completeQcRejectedCount: 0,
    completeMasterCartonsCount: 4,
    completeUnitsPacked: 100,
    completeStagingBayStaged: true,
    completeStagingCartonCountMatched: true,
    completeStagingRack: '',
    completeDeliveryAddress: '',
    completeCourierName: '',
    completeTrackingNumber: '',
    completeDispatchDate: '',
    completeDriverPhone: '',
    completeDeliveryDate: new Date().toISOString().split('T')[0],
    completeReceivedBy: '',
    completeRecipientPhone: '',
    completePodNumber: '',
    completeClientRating: 5,
    completeSupportResolution: 'Delivered & Client Fully Satisfied',
    completeClientFeedback: 'Sample and bulk garments matched our exact specifications. Excellent delivery!',

    // Embroidery
    embroideryPendingReasonFlag: '',
    embroideryPendingReasonDesc: '',
    embroideryPendingDispatchAttachments: [],
    embroideryStockDispatched: '',
    embroideryStockModeOfDelivery: '',
    embroideryStockQuantityDispatched: '',
    embroideryStockDispatchDate: new Date().toISOString().split('T')[0],
    embroideryStockDispatchAttachments: [],
    embroideryVendorReceived: '',
    embroideryVendorReceivedAttachments: [],
    embroideryVendorDispatchedToStaging: '',
    embroideryStagingQtyReceived: '0',
    embroideryStagingQtyNotReceived: '0',
    embroideryVendorDispatchAttachments: [],

    note: '',
    assignedTo: '',
  });
  const [submittingStageAction, setSubmittingStageAction] = useState(false);
  const submittingStageRef = useRef(false);
  const submittingLeadRef = useRef(false);

  const syncUpdatedLeadInList = (updatedLead) => {
    if (!updatedLead?._id) return;
    setLeadsList((prev) => {
      const exists = prev.some((l) => l._id === updatedLead._id);
      const next = exists
        ? prev.map((l) => (l._id === updatedLead._id ? { ...l, ...updatedLead } : l))
        : [updatedLead, ...prev];
      try {
        sessionStorage.setItem("omission_cached_leads", JSON.stringify(next));
      } catch (_) { }
      return next;
    });
  };

  const fetchAllLeads = () => {
    api.get('/api/leads')
      .then((res) => {
        if (res.data?.data) {
          setLeadsList(res.data.data);
          try {
            sessionStorage.setItem("omission_cached_leads", JSON.stringify(res.data.data));
          } catch (_) { }
        }
      })
      .catch((err) => console.error('Error fetching leads:', err));
  };

  useLiveSync(fetchAllLeads, { resources: ["leads", "tasks", "invoices", "stock-room"] });

  const handleFileChange = (field, nameField, e) => {
    const selectedFiles = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;
    const filesKey = `${field}Files`;
    const existingFiles = Array.isArray(formData[filesKey]) ? formData[filesKey] : [];

    if (existingFiles.length + selectedFiles.length > 5) {
      alert('You can upload a maximum of 5 files.');
      if (e.target) e.target.value = '';
      return;
    }

    for (const file of selectedFiles) {
      if (file.size > 15 * 1024 * 1024) {
        alert(`File "${file.name}" exceeds the 15MB limit.`);
        if (e.target) e.target.value = '';
        return;
      }
    }

    Promise.all(
      selectedFiles.map(
        (file) =>
          new Promise((resolve) => {
            if (file.type && file.type.startsWith('image/')) {
              const reader = new FileReader();
              reader.onload = (evt) => {
                const img = new Image();
                img.onload = () => {
                  let width = img.width;
                  let height = img.height;
                  const maxDim = 1200;
                  if (width > maxDim || height > maxDim) {
                    if (width > height) {
                      height = Math.round((height * maxDim) / width);
                      width = maxDim;
                    } else {
                      width = Math.round((width * maxDim) / height);
                      height = maxDim;
                    }
                  }
                  const canvas = document.createElement('canvas');
                  canvas.width = width;
                  canvas.height = height;
                  const ctx = canvas.getContext('2d');
                  ctx.drawImage(img, 0, 0, width, height);

                  const compressedUrl = canvas.toDataURL('image/jpeg', 0.82);
                  resolve({
                    data: compressedUrl,
                    name: file.name.replace(/\.[^/.]+$/, '') + '.jpg',
                  });
                };
                img.onerror = () => resolve({ data: evt.target.result, name: file.name });
                img.src = evt.target.result;
              };
              reader.onerror = () => resolve({ data: '', name: file.name });
              reader.readAsDataURL(file);
            } else {
              const reader = new FileReader();
              reader.onload = () => resolve({ data: reader.result, name: file.name });
              reader.onerror = () => resolve({ data: '', name: file.name });
              reader.readAsDataURL(file);
            }
          })
      )
    ).then((loadedFiles) => {
      setFormData((prev) => {
        const prevArr = Array.isArray(prev[filesKey]) ? prev[filesKey] : [];
        const updatedArr = [...prevArr, ...loadedFiles].slice(0, 5);
        const first = updatedArr[0] || { data: '', name: '' };
        return {
          ...prev,
          [filesKey]: updatedArr,
          [field]: first.data,
          [nameField]: first.name,
          ...(field === 'logoDesign' ? { attachment: first.data, attachmentName: first.name } : {}),
        };
      });
      if (e.target) e.target.value = '';
    });
  };

  const handleRemoveFile = (field, nameField, ref, indexToRemove) => {
    const filesKey = `${field}Files`;
    setFormData((prev) => {
      const prevArr = Array.isArray(prev[filesKey]) ? prev[filesKey] : [];
      const updatedArr =
        typeof indexToRemove === 'number'
          ? prevArr.filter((_, idx) => idx !== indexToRemove)
          : [];
      const first = updatedArr[0] || { data: '', name: '' };
      return {
        ...prev,
        [filesKey]: updatedArr,
        [field]: first.data,
        [nameField]: first.name,
        ...(field === 'logoDesign' ? { attachment: first.data, attachmentName: first.name } : {}),
      };
    });
    if (ref?.current) {
      ref.current.value = '';
    }
  };

  const handleAttachmentChange = (e) => handleFileChange('logoDesign', 'logoDesignName', e);

  const handleRemoveAttachment = () => handleRemoveFile('logoDesign', 'logoDesignName', logoDesignInputRef);

  const resetFormToCurrentOrder = () => {
    if (orderApprovalData) {
      const d = orderApprovalData;
      setFormData({
        createdOn: d.createdOn || (d.createdAt ? new Date(d.createdAt).toISOString().split('T')[0] : '') || new Date().toISOString().split('T')[0],
        backupEmployee: d.backupEmployee || '',
        source: d.source || '',
        companyName: d.companyName || '',
        clientName: d.clientName || '',
        companyAddress: d.companyAddress || '',
        state: d.state ? String(d.state).toUpperCase() : '',
        pincode: d.pincode || '',
        phoneNumber: d.phoneNumber || '',
        repeatedOrder: d.repeatedOrder || 'No',
        scheduleDate: d.scheduleDate || '',
        scheduleTime: d.scheduleTime || '',
        additionalNote: d.additionalNote || '',
        orderId: d.orderId || '',
        logoDesign: d.logoDesign || d.attachment || '',
        logoDesignName: d.logoDesignName || d.attachmentName || '',
        logoDesignFiles: Array.isArray(d.logoDesignFiles) && d.logoDesignFiles.length > 0
          ? d.logoDesignFiles
          : (d.logoDesign || d.attachment ? [{ data: d.logoDesign || d.attachment, name: d.logoDesignName || d.attachmentName || 'File 1' }] : []),
        digitalDesign: d.digitalDesign || '',
        digitalDesignName: d.digitalDesignName || '',
        digitalDesignFiles: Array.isArray(d.digitalDesignFiles) && d.digitalDesignFiles.length > 0
          ? d.digitalDesignFiles
          : (d.digitalDesign ? [{ data: d.digitalDesign, name: d.digitalDesignName || 'File 1' }] : []),
        attachment: d.attachment || d.logoDesign || '',
        attachmentName: d.attachmentName || d.logoDesignName || '',
        logoName: d.logoName || '',
        totalQuantity: d.totalQuantity || '',
        totalAmount: d.totalAmount || '',
        gst: d.gst || '',
        netAmount: d.netAmount || '',
        advanceAmount: d.advanceAmount || '',
        pendingAmount: d.pendingAmount || '',
        deliveryDate: d.deliveryDate ? (d.deliveryDate.includes('T') ? d.deliveryDate.split('T')[0] : d.deliveryDate) : getDefaultDeliveryDate(),
        urgency: d.urgency || '',
        modeOfDelivery: d.modeOfDelivery || '',
      });
      setOrderStage(d.orderStage || 'sample');
      setSubStage(d.subStage || 'order');
      setItems(d.items || []);
      const q = (d.query || 'lead').toLowerCase().trim();
      setQuery(q);
      setIsSubmitted(q === 'order');
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    resetFormToCurrentOrder();
  };

  const handleOrderStageChange = (e) => {
    const newStage = e.target.value.toLowerCase();
    setOrderStage(newStage);
    const validOptions = SUB_STAGE_OPTIONS_BY_ORDER_STAGE[newStage] || [];
    const currentSubSlug = (!subStage || subStage === 'new' || subStage === 'leads')
      ? 'order'
      : subStage.toLowerCase().replace(/\s+/g, '-');
    const exists = validOptions.find(opt => opt.slug === currentSubSlug);
    if (exists) {
      setSelectedStage(exists.label);
    } else {
      const firstOpt = validOptions[0] || { label: 'Review', slug: 'order' };
      setSubStage(firstOpt.slug);
      setSelectedStage(firstOpt.label);
    }
  };

  const handleSubStageChange = (e) => {
    const newSubSlug = e.target.value;
    setSubStage(newSubSlug);
    const activeStageKey = (orderStage || 'sample').toLowerCase();
    const validOptions = SUB_STAGE_OPTIONS_BY_ORDER_STAGE[activeStageKey] || [];
    const matched = validOptions.find(opt => opt.slug === newSubSlug);
    if (matched) {
      setSelectedStage(matched.label);
    }
  };

  const handleSaveExistingOrder = async (explicitAction) => {
    if (isFormSavingRef.current) return;
    if (isLeadManager) {
      alert('Lead Manager cannot edit order forms.');
      return;
    }
    const phone = (formData.phoneNumber || '').trim();
    if (!/^\d{10}$/.test(phone)) {
      setPhoneTouched(true);
      alert('Phone number must be of 10 digits.');
      return;
    }

    const rawLeadQuery = (query || '').toLowerCase().trim() === 'lead';
    const wasLeadBefore = (orderApprovalData?.query || 'lead').toLowerCase().trim() !== 'order';
    const isExplicitSave = explicitAction === 'save';
    const isExplicitUpdate = explicitAction === 'update';
    const isExplicitSubmit = explicitAction === 'submit';
    const isSavingDraftOnLead = rawLeadQuery || (wasLeadBefore && !isSubmitted && (isExplicitSave || isExplicitUpdate));
    const isLeadQuery = isSavingDraftOnLead;

    if (!isLeadQuery && !isExplicitSave && !isExplicitUpdate) {
      if (
        !(formData.companyName || '').trim() ||
        !(formData.clientName || '').trim() ||
        !(formData.companyAddress || '').trim() ||
        !(formData.state || '').trim()
      ) {
        alert('Please fill in all mandatory fields: Company Name, Client Name, Company Address, and State.');
        return;
      }

      const totalQty = Number(formData.totalQuantity);
      if (!formData.totalQuantity || isNaN(totalQty) || totalQty <= 0) {
        alert('Please enter a valid Total Quantity (pcs).');
        return;
      }

      if (
        formData.totalAmount === '' ||
        formData.netAmount === '' ||
        formData.advanceAmount === '' ||
        formData.pendingAmount === '' ||
        !(formData.urgency || '').trim() ||
        !(formData.deliveryDate || '').trim()
      ) {
        alert('Please fill in all mandatory Order Information fields (Total Amount, Net Amount, Advance Amount, Pending Amount, Urgency, and Delivery Date).');
        return;
      }

      const hasLogoDesign =
        (Array.isArray(formData.logoDesignFiles) && formData.logoDesignFiles.length > 0) ||
        Boolean(formData.logoDesign) ||
        Boolean(formData.attachment);
      if (!hasLogoDesign) {
        alert('Please upload Logo Design attachment (mandatory).');
        return;
      }

      const hasDigitalDesign =
        (Array.isArray(formData.digitalDesignFiles) && formData.digitalDesignFiles.length > 0) ||
        Boolean(formData.digitalDesign);
      if (!hasDigitalDesign) {
        alert('Please upload Digital Design attachment (mandatory).');
        return;
      }

      if (!validateOrderItems(items)) {
        return;
      }
    }

    try {
      isFormSavingRef.current = true;
      setIsFormSaving(true);
      const currentEmpName = formData.employeeName || (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || 'Sales Executive'));
      const prevStage = (orderApprovalData?.orderStage || 'sample').toLowerCase();
      const prevSub = (orderApprovalData?.subStage || 'order').toLowerCase().replace(/\s+/g, '-');
      const targetOrderStage = isLeadQuery ? '' : (orderStage || 'sample').toLowerCase();
      const targetSubStage = isLeadQuery ? 'leads' : ((!subStage || subStage === 'new' || subStage === 'leads') ? 'order' : subStage.toLowerCase().replace(/\s+/g, '-'));
      const stageChangedByCEO = isCEO && !isLeadQuery && (targetOrderStage !== prevStage || targetSubStage !== prevSub);

      const isDraftBefore = !isLeadQuery && (orderApprovalData?.approvalStatus === 'Draft' || orderApprovalData?.leadApproval?.status === 'Draft' || orderApprovalData?.isDraft);
      const isSubmittingDraftOrLead = !isLeadQuery && (isExplicitSubmit || (!isExplicitSave && !isExplicitUpdate && ((wasLeadBefore && !isLeadQuery) || isDraftBefore)));
      const isDraftSaving = !isLeadQuery && (isExplicitSave || (isExplicitUpdate && isDraftBefore) || (!isSubmittingDraftOrLead && !isExplicitUpdate && isDraftBefore));

      const payload = {
        _id: editId,
        createdBy: currentUser?.id || 'sales',
        performedBy: currentUser?.name || (isCEO ? 'Adam' : currentEmpName),
        performedByRole: isCEO ? 'CEO' : (currentUser?.role || 'Sales Executive'),
        performedById: currentUser?.id || (isCEO ? 'admin' : 'sales'),
        logAction: stageChangedByCEO
          ? `Stage override to ${targetOrderStage.toUpperCase()} → ${targetSubStage} by CEO`
          : (isLeadQuery
            ? 'Lead Saved (Draft)'
            : (isSubmittingDraftOrLead
              ? (wasLeadBefore ? 'Lead Converted to Order & Submitted' : 'Order Submitted for Clearance')
              : (isDraftSaving
                ? (wasLeadBefore ? 'Lead Converted to Order & Saved (Draft)' : 'Order Edited & Saved (Draft)')
                : 'Order Edited'))),
        action: isSubmittingDraftOrLead ? 'submit' : 'save',
        isDraft: isLeadQuery ? true : (isSubmittingDraftOrLead ? false : (isDraftSaving || isDraftBefore || false)),
        query: isLeadQuery ? 'lead' : 'order',
        queryStatus,
        orderStage: targetOrderStage,
        subStage: targetSubStage,
        ...formData,
        employeeName: currentEmpName,
        orderId: formData.orderId,
        items,
        approvalStatus: isLeadQuery
          ? 'Lead'
          : (isCEO
            ? 'Approved'
            : (isSubmittingDraftOrLead ? 'Pending' : (isDraftSaving ? 'Draft' : (orderApprovalData?.approvalStatus || 'Pending')))),
        leadApproval: isLeadQuery ? {
          status: 'Not Applicable',
          note: '',
          author: '',
        } : (isCEO ? {
          status: 'Approved',
          note: stageChangedByCEO ? `Approved & stage moved to ${targetOrderStage} → ${targetSubStage} by CEO` : (orderApprovalData?.leadApproval?.note || 'Approved by CEO'),
          author: currentUser?.name ? `${currentUser.name} (CEO)` : 'Adam (CEO)',
          updatedAt: new Date(),
        } : (isSubmittingDraftOrLead ? {
          status: 'Pending',
          note: '',
          author: '',
          resubmittedAt: new Date(),
        } : (isDraftSaving ? {
          status: 'Draft',
          note: '',
          author: '',
        } : (orderApprovalData?.leadApproval || { status: 'Pending', note: '', author: '' })))),
      };

      if (isCEO && !isLeadQuery) {
        payload.stockApproval = {
          status: 'Approved',
          note: 'Cleared by CEO override',
          author: currentUser?.name ? `${currentUser.name} (CEO)` : 'Adam (CEO)',
          updatedAt: new Date(),
        };
        payload.productionApproval = {
          status: 'Approved',
          note: 'Cleared by CEO override',
          author: currentUser?.name ? `${currentUser.name} (CEO)` : 'Adam (CEO)',
          updatedAt: new Date(),
        };
        if (!payload.stockTaskStage || payload.stockTaskStage !== 'completed') {
          payload.stockTaskStage = 'completed';
        }
        if (targetSubStage === 'printing') {
          payload.productionTaskStage = 'logo_printing';
        } else if (['quality-check', 'packaging', 'staging-room', 'payment-confirmation', 'delivery-pending', 'delivered', 'customer-support'].includes(targetSubStage)) {
          payload.productionTaskStage = 'completed';
        }
      }

      const res = await api.post('/api/leads', payload);
      alert(isLeadQuery
        ? 'Lead saved in draft successfully!'
        : (isSubmittingDraftOrLead
          ? ((wasLeadBefore && !isLeadQuery) ? 'Order submitted successfully!\nSent to Lead Manager for approval.' : 'Order submitted for Lead Manager approval successfully!')
          : (isDraftSaving
            ? 'Order saved as draft successfully!'
            : (stageChangedByCEO ? `Order stage moved to ${targetOrderStage.toUpperCase()} → ${targetSubStage} successfully!` : 'Order updated successfully!'))));
      if (res.data?.data) {
        const updatedRecord = res.data.data;
        setOrderApprovalData(updatedRecord);
        syncUpdatedLeadInList(updatedRecord);
      }
      if (isLeadQuery) {
        setQuery('lead');
        setIsSubmitted(false);
      }
      setIsEditing(false);

      if (isCEO && !isLeadQuery) {
        const isEmbSave = isOrderEmbroidery({ printingType: formData.printingType, items });
        navigate(isEmbSave ? `/order/embroidery/sample/${targetSubStage}` : `/order/${targetOrderStage}/${targetSubStage}`);
        return;
      }

      if (!isLeadQuery && searchParams.get('from')?.includes('/order/leads')) {
        const targetStage = orderStage || 'sample';
        const targetSub = !subStage || subStage === 'new' || subStage === 'leads' ? 'order' : subStage.replace(/\s+/g, '-');
        const isEmbSave = isOrderEmbroidery({ printingType: formData.printingType, items });
        navigate(isEmbSave ? `/order/embroidery/sample/${targetSub}` : `/order/${targetStage}/${targetSub}`);
      }
    } catch (err) {
      console.error('Error updating order:', err);
      alert('Failed to update: ' + (err.response?.data?.message || err.message));
    } finally {
      isFormSavingRef.current = false;
      setIsFormSaving(false);
    }
  };

  const getLeadApproval = () => {
    if (orderApprovalData?.leadApproval?.status) {
      return orderApprovalData.leadApproval;
    }
    if (orderApprovalData?.approvalStatus === 'Approved') {
      return {
        status: 'Approved',
        note: '',
        author: 'Lead Manager',
        updatedAt: null,
      };
    }
    if (orderApprovalData?.approvalStatus === 'Referred Back') {
      return {
        status: 'Referred Back',
        note: '',
        author: 'Lead Manager',
        updatedAt: null,
      };
    }
    const comments = orderApprovalData?.approvalComments || [];
    const leadComment = [...comments].reverse().find(c =>
      (c.role && c.role.toLowerCase().includes('lead manager')) ||
      (c.author && c.author.toLowerCase().includes('sarah')) ||
      (c.comment && c.comment.toLowerCase().includes('lead manager'))
    );
    if (leadComment) {
      return {
        status: leadComment.status || 'Pending',
        note: leadComment.comment || '',
        author: leadComment.author || 'Sarah Jenkins',
        updatedAt: leadComment.createdAt,
      };
    }
    return {
      status: orderApprovalData?.approvalStatus || 'Pending',
      note: '',
      author: 'Sarah Jenkins',
      updatedAt: null,
    };
  };

  const getStockApproval = () => {
    const stock = orderApprovalData?.stockApproval;
    if (
      stock &&
      stock.status &&
      stock.note !== 'Approved by Lead Manager' &&
      !stock.note?.toLowerCase().includes('approved by lead manager') &&
      stock.author !== 'Sarah Jenkins'
    ) {
      return stock;
    }
    const comments = orderApprovalData?.approvalComments || [];
    const stockComment = [...comments].reverse().find(c =>
      ((c.role && c.role.toLowerCase().includes('stock')) ||
        (c.author && c.author.toLowerCase().includes('elena'))) &&
      !c.role?.toLowerCase().includes('lead manager') &&
      !c.comment?.toLowerCase().includes('approved by lead manager')
    );
    if (stockComment) {
      return {
        status: stockComment.status || 'Pending',
        note: stockComment.comment || '',
        author: stockComment.author || 'Elena Rostova',
      };
    }
    return {
      status: 'Pending',
      note: '',
      author: 'Elena Rostova',
    };
  };

  const getProductionApproval = () => {
    const prod = orderApprovalData?.productionApproval;
    if (
      prod &&
      prod.status &&
      prod.note !== 'Approved by Lead Manager' &&
      !prod.note?.toLowerCase().includes('approved by lead manager') &&
      prod.author !== 'Sarah Jenkins'
    ) {
      return prod;
    }
    const comments = orderApprovalData?.approvalComments || [];
    const prodComment = [...comments].reverse().find(c =>
      ((c.role && c.role.toLowerCase().includes('production')) ||
        (c.author && c.author.toLowerCase().includes('marcus'))) &&
      !c.role?.toLowerCase().includes('lead manager') &&
      !c.comment?.toLowerCase().includes('approved by lead manager')
    );
    if (prodComment) {
      return {
        status: prodComment.status || 'Pending',
        note: prodComment.comment || '',
        author: prodComment.author || 'Marcus Vance',
      };
    }
    return {
      status: 'Pending',
      note: '',
      author: 'Marcus Vance',
    };
  };

  const leadAppr = getLeadApproval();
  const stockAppr = getStockApproval();
  const prodAppr = getProductionApproval();
  const isLeadSubmitted = leadAppr.status === 'Approved';
  const isOrderReferredBack =
    orderApprovalData?.approvalStatus === 'Referred Back' ||
    leadAppr.status === 'Referred Back' ||
    stockAppr.status === 'Referred Back' ||
    prodAppr.status === 'Referred Back';

  const handleLeadManagerAction = async (status, noteOverride = '') => {
    if (!editId || submittingLeadAction || submittingLeadRef.current) return;
    if (isEditingItems) {
      alert('You have unsaved item edits. Please click "Save Items" or "Cancel" in the Add Item section first.');
      return;
    }
    if (status === 'Approved' && isLeadSubmitted) return;

    const finalNote = (noteOverride || leadManagerNote || '').trim();
    if (status === 'Referred Back' && !finalNote) {
      alert('Additional note is mandatory with every refer back. Please enter instructions or changes required for the sales executive.');
      return;
    }

    submittingLeadRef.current = true;
    setSubmittingLeadAction(true);
    setActionSuccessMsg('');
    try {
      const payload = {
        status,
        department: 'lead_manager',
        role: 'Lead Manager',
        author: currentUser?.name || 'Sarah Jenkins',
        comment: finalNote || (status === 'Approved' ? (currentUser?.id === 'admin' ? 'Submitted by CEO' : 'Submitted by Lead Manager') : 'Referred back by Lead Manager'),
      };

      const res = await api.patch(`/api/leads/${editId}/approval`, payload);
      if (res.data?.success) {
        setOrderApprovalData(res.data.data);
        syncUpdatedLeadInList(res.data.data);
        const msg = status === 'Approved'
          ? `Order #${res.data.data?.orderId || 'Order'} approved successfully! Moved to next stage (${(res.data.data?.subStage || 'dtf-pending').replace(/-/g, ' ').toUpperCase()}).`
          : `Order #${res.data.data?.orderId || 'Order'} referred back to sales executive with mandatory correction note.`;
        setActionSuccessMsg(msg);
        setLeadManagerNote('');
        setReferBackReason('');
        setReferModalOpen(false);
        setTimeout(() => setActionSuccessMsg(''), 6000);

        const target = searchParams.get('from')?.includes('/approvals')
          ? searchParams.get('from')
          : '/approvals';
        navigate(target, {
          state: {
            toast: {
              message: msg,
              type: status === 'Approved' ? 'success' : 'info'
            }
          }
        });
      }
    } catch (err) {
      console.error('Error submitting lead approval:', err);
      alert(err.response?.data?.message || 'Failed to update lead approval status.');
    } finally {
      submittingLeadRef.current = false;
      setSubmittingLeadAction(false);
    }
  };

  // Load pre-filled data when an id is in the URL
  useEffect(() => {
    if (location.pathname === '/order/create-lead') {
      if (editId) {
        api.get(`/api/leads/${editId}`)
          .then((res) => {
            if (res.data?.data) {
              const d = res.data.data;
              setOrderApprovalData(d);
              const sampleCount = d.stockTaskData?.sampleDeduction || d.productionTaskData?.sampleLogosCount || 1;
              const totalQty = d.totalQuantity || 100;
              const fromUrl = searchParams.get('from') || '';
              let stageNote = '';
              if (fromUrl.includes('/pending-dispatch')) {
                stageNote = d.embroideryPendingDispatchData?.note || d.stockTaskData?.note || '';
              } else if (fromUrl.includes('/stock-dispatch')) {
                stageNote = d.embroideryStockDispatchData?.note || d.embroideryPendingDispatchData?.note || d.stockTaskData?.note || '';
              } else if (fromUrl.includes('/vendor-received')) {
                stageNote = d.embroideryVendorReceivedData?.note || d.embroideryStockDispatchData?.note || '';
              } else if (fromUrl.includes('/received-at-staging-room') || fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) {
                stageNote = d.embroideryVendorDispatchData?.note || d.embroideryVendorReceivedData?.note || '';
              } else if (fromUrl.includes('/customer-approval-awaiting')) {
                stageNote = d.customerApprovalData?.note || d.sampleStagingGroundData?.note || '';
              } else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) {
                stageNote = d.sampleStagingGroundData?.note || d.sampleReadyToPickUpData?.note || '';
              } else if (fromUrl.includes('/ready-to-pick-production')) {
                stageNote = d.productionHandoverData?.note || '';
              } else if (fromUrl.includes('/ready-to-pick-up')) {
                stageNote = (d.orderStage || '').toLowerCase() === 'partial'
                  ? (d.partialReadyToPickUpData?.note || d.partialPackagingData?.note || '')
                  : (d.sampleReadyToPickUpData?.note || d.printingStageData?.note || '');
              } else if (fromUrl.includes('/partial/payment-confirmation') || fromUrl.includes('/payment-confirmation')) {
                stageNote = d.partialPaymentConfirmationData?.note || d.partialStagingRoomData?.note || '';
              } else if (fromUrl.includes('/partial/staging-room') || fromUrl.includes('/staging-room')) {
                stageNote = d.partialStagingRoomData?.note || d.partialPackagingData?.note || '';
              } else if (fromUrl.includes('/partial/packaging') || (fromUrl.includes('/packaging') && fromUrl.includes('/partial'))) {
                stageNote = d.partialPackagingData?.note || d.partialQualityCheckData?.note || '';
              } else if (fromUrl.includes('/partial/quality-check') || (fromUrl.includes('/quality-check') && fromUrl.includes('/partial'))) {
                stageNote = d.partialQualityCheckData?.note || d.partialPrintingData?.note || '';
              } else if (fromUrl.includes('/partial/printing') || (fromUrl.includes('/printing') && fromUrl.includes('/partial'))) {
                stageNote = d.partialPrintingData?.note || '';
              } else if (fromUrl.includes('/complete/customer-support') || fromUrl.includes('/embroidery/sample/customer-support')) {
                stageNote = d.completeCustomerSupportData?.note || d.completeDeliveredData?.note || '';
              } else if (fromUrl.includes('/complete/delivered') || fromUrl.includes('/embroidery/sample/delivered')) {
                stageNote = d.completeDeliveredData?.note || d.completeDeliveryPendingData?.note || '';
              } else if (fromUrl.includes('/complete/delivery-pending') || fromUrl.includes('/embroidery/sample/delivery-pending')) {
                stageNote = d.completeDeliveryPendingData?.note || d.completeStagingRoomData?.note || d.embroideryVendorDispatchData?.note || d.completePackagingData?.note || '';
              } else if (fromUrl.includes('/complete/staging-room')) {
                stageNote = d.completeStagingRoomData?.note || d.completeReadyToPickUpData?.note || d.completePackagingData?.note || '';
              } else if (fromUrl.includes('/complete/ready-to-pick-up')) {
                stageNote = d.completeReadyToPickUpData?.note || d.completePackagingData?.note || '';
              } else if (fromUrl.includes('/complete/packaging')) {
                stageNote = d.completePackagingData?.note || d.completeQualityCheckData?.note || '';
              } else if (fromUrl.includes('/complete/quality-check')) {
                stageNote = d.completeQualityCheckData?.note || d.completePrintingData?.note || '';
              } else if (fromUrl.includes('/complete/printing')) {
                stageNote = d.completePrintingData?.note || '';
              } else {
                stageNote = d.printingStageData?.note || '';
              }

              const isPartialStageLoad = (d.orderStage || '').toLowerCase() === 'partial';
              const isCompleteStageLoad = (d.orderStage || '').toLowerCase() === 'complete';
              const printingData = d.printingStageData || {};
              const readyPickupData = isPartialStageLoad
                ? (d.partialReadyToPickUpData || {})
                : isCompleteStageLoad
                  ? (d.completeReadyToPickUpData || {})
                  : (d.sampleReadyToPickUpData || {});
              const stagingGroundData = d.sampleStagingGroundData || {};
              const customerData = d.customerApprovalData || {};
              const partialDefaultQty = Number(customerData.partialQuantity) ||
                Number(d.stockTaskData?.batchQuantity) ||
                Number(d.productionTaskData?.batchQuantity) ||
                totalQty || 18;
              const orderTotalQty = Number(d.totalQuantity) || totalQty || 100;
              const hasPartialRun = Boolean(
                customerData.partialQuantity ||
                d.partialPrintingData ||
                d.orderStage === 'complete' ||
                d.orderStage === 'partial' ||
                String(d.stageId || d.currentStageId || '').startsWith('PRT') ||
                String(d.stageId || d.currentStageId || '').startsWith('CMP')
              );
              const completeDefaultQty = hasPartialRun
                ? Math.max(0, orderTotalQty - partialDefaultQty)
                : orderTotalQty;
              const initialStockReceived = printingData.stockSampleReceived !== undefined ? printingData.stockSampleReceived : '';
              const initialProdReceived = printingData.prodSampleReceived !== undefined ? printingData.prodSampleReceived : '';
              const initialPrintingReceived = readyPickupData.printingSampleReceived !== undefined ? readyPickupData.printingSampleReceived : '';
              const initialReadyToPickReceived = stagingGroundData.readyToPickSampleReceived !== undefined ? stagingGroundData.readyToPickSampleReceived : '';
              let initialCustomerApproved = '';
              if (customerData.customerApproved === true || customerData.customerApproved === 'yes') {
                initialCustomerApproved = 'yes';
              } else if (customerData.customerApproved === false || customerData.customerApproved === 'no') {
                initialCustomerApproved = 'no';
              }

              const initialPaymentStatus = customerData.paymentStatus || '';
              const totalOrderAmount = Number(d.netAmount || d.totalAmount || 0);
              let initialAmountReceived = customerData.amountReceived !== undefined ? customerData.amountReceived : (customerData.amountPaid || d.advanceAmount || '');
              let initialBalanceRemaining = customerData.balanceRemaining !== undefined ? customerData.balanceRemaining : '';
              if (initialBalanceRemaining === '' && totalOrderAmount > 0 && initialAmountReceived !== '') {
                initialBalanceRemaining = Math.max(0, totalOrderAmount - Number(initialAmountReceived));
              }

              const printingPickupCount = isPartialStageLoad
                ? (d.partialPackagingData?.packedCount || d.partialPrintingData?.printedCount || partialDefaultQty)
                : isCompleteStageLoad
                  ? (d.completePackagingData?.totalUnitsPacked || d.completePrintingData?.printedCount || completeDefaultQty)
                  : (printingData.readyToPickupCount || printingData.printedCount || sampleCount || 1);

              let initialStageStatus = printingData.printingStatus;
              if (fromUrl.includes('/pending-dispatch')) {
                const v = d.embroideryPendingDispatchData?.hasPendingReason;
                initialStageStatus = v === 'yes' ? 'On Hold' : v === 'no' ? 'Complete' : (d.embroideryPendingDispatchData?.stageStatus || 'Work in Progress');
              } else if (fromUrl.includes('/stock-dispatch')) {
                const isDone = d.embroideryStockDispatchData?.dispatchComplete || d.embroideryStockDispatchData?.dispatched === 'yes';
                initialStageStatus = isDone ? 'Complete' : (d.embroideryStockDispatchData?.stageStatus || 'Work in Progress');
              } else if (fromUrl.includes('/vendor-received')) {
                const v = d.embroideryVendorReceivedData?.received;
                initialStageStatus = v === 'no' ? 'On Hold' : v === 'yes' ? 'Complete' : (d.embroideryVendorReceivedData?.stageStatus || 'Work in Progress');
              } else if (fromUrl.includes('/received-at-staging-room') || fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) {
                const isDone = d.embroideryVendorDispatchData?.stagingReady || d.embroideryVendorDispatchData?.dispatchedToStaging === 'yes';
                initialStageStatus = isDone ? 'Complete' : (d.embroideryVendorDispatchData?.stageStatus || 'Work in Progress');
              } else if (fromUrl.includes('/embroidery/sample/delivery-pending')) {
                initialStageStatus = d.completeDeliveryPendingData?.dispatchComplete ? 'Complete' : 'Work in Progress';
              } else if (fromUrl.includes('/embroidery/sample/delivered')) {
                initialStageStatus = d.completeDeliveredData?.deliveryVerified ? 'Complete' : 'Work in Progress';
              } else if (fromUrl.includes('/embroidery/sample/customer-support')) {
                initialStageStatus = (d.isCompleted || d.approvalStatus === 'Completed' || d.completeCustomerSupportData?.orderFulfilled) ? 'Complete' : 'Work in Progress';
              } else if (fromUrl.includes('/customer-approval-awaiting')) {
                if (initialCustomerApproved === 'no') {
                  initialStageStatus = 'On Hold';
                } else if (initialCustomerApproved === 'yes') {
                  initialStageStatus = 'Complete';
                } else {
                  initialStageStatus = customerData.stageStatus || 'Work in Progress';
                }
              } else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) {
                if (initialReadyToPickReceived === 'no') {
                  initialStageStatus = 'On Hold';
                } else if (initialReadyToPickReceived === 'yes') {
                  initialStageStatus = 'Complete';
                } else {
                  initialStageStatus = stagingGroundData.stagingStatus || 'Work in Progress';
                }
              } else if (fromUrl.includes('/partial/staging-room')) {
                initialStageStatus = d.partialStagingRoomData?.dispatchReady ? 'Complete' : (d.partialStagingRoomData?.stagingStatus || 'Work in Progress');
              } else if (fromUrl.includes('/complete/staging-room')) {
                initialStageStatus = d.completeStagingRoomData?.dispatchReady ? 'Complete' : (d.completeStagingRoomData?.stagingStatus || 'Work in Progress');
              } else if (fromUrl.includes('/ready-to-pick-production')) {
                const prodHandover = d.productionHandoverData || {};
                if (prodHandover.logoReceived === 'no') {
                  initialStageStatus = 'On Hold';
                } else if (prodHandover.logoReceived === 'yes') {
                  initialStageStatus = 'Complete';
                } else {
                  initialStageStatus = 'Work in Progress';
                }
              } else if (fromUrl.includes('/ready-to-pick-up')) {
                if (initialPrintingReceived === 'no' || readyPickupData.sampleRequirementMatch === false) {
                  initialStageStatus = 'On Hold';
                } else if (initialPrintingReceived === 'yes') {
                  initialStageStatus = 'Complete';
                } else {
                  initialStageStatus = readyPickupData.pickupStatus || 'Work in Progress';
                }
              } else if (!initialStageStatus) {
                if (initialStockReceived === 'no' || initialProdReceived === 'no') {
                  initialStageStatus = 'On Hold';
                } else if (initialStockReceived === 'yes' && initialProdReceived === 'yes') {
                  initialStageStatus = 'Complete';
                } else {
                  initialStageStatus = 'Work in Progress';
                }
              }

              // Determine initial assignedTo:
              // Printing starts fresh with its own choice (does not inherit from stock/production tasks)
              // Stages after Printing carry forward the assignedTo value from the previous stage
              let initialAssignedTo = '';
              const isPrintingView = fromUrl.includes('/printing');
              const isSample = (d.orderStage || 'sample').toLowerCase() === 'sample';
              const isPartial = (d.orderStage || '').toLowerCase() === 'partial';
              const isComplete = (d.orderStage || '').toLowerCase() === 'complete';

              if (isOrderEmbroidery(d) || fromUrl.includes('/embroidery')) {
                if (fromUrl.includes('/pending-dispatch')) {
                  initialAssignedTo = d.embroideryPendingDispatchData?.assignedTo || d.stockTaskData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/stock-dispatch')) {
                  initialAssignedTo = d.embroideryStockDispatchData?.assignedTo || d.embroideryPendingDispatchData?.assignedTo || d.stockTaskData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/vendor-received')) {
                  initialAssignedTo = d.embroideryVendorReceivedData?.assignedTo || d.embroideryStockDispatchData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/received-at-staging-room') || fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) {
                  initialAssignedTo = d.embroideryVendorDispatchData?.assignedTo || d.embroideryVendorReceivedData?.assignedTo || d.embroideryStockDispatchData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/delivery-pending')) {
                  initialAssignedTo = d.completeDeliveryPendingData?.assignedTo || d.embroideryVendorDispatchData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/delivered')) {
                  initialAssignedTo = d.completeDeliveredData?.assignedTo || d.completeDeliveryPendingData?.assignedTo || d.assignedTo || '';
                } else if (fromUrl.includes('/customer-support')) {
                  initialAssignedTo = d.completeCustomerSupportData?.assignedTo || d.completeDeliveredData?.assignedTo || d.assignedTo || '';
                } else {
                  initialAssignedTo = d.assignedTo || d.stockTaskData?.assignedTo || '';
                }
              } else if (isPrintingView) {
                if (isPartial) initialAssignedTo = d.partialPrintingData?.assignedTo || '';
                else if (isComplete) initialAssignedTo = d.completePrintingData?.assignedTo || '';
                else initialAssignedTo = printingData.assignedTo || '';
              } else {
                if (isPartial) {
                  if (fromUrl.includes('/quality-check')) initialAssignedTo = d.partialQualityCheckData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/packaging')) initialAssignedTo = d.partialPackagingData?.assignedTo || d.partialQualityCheckData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/ready-to-pick-up')) initialAssignedTo = d.partialReadyToPickUpData?.assignedTo || d.partialPackagingData?.assignedTo || d.partialQualityCheckData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/staging-room')) initialAssignedTo = d.partialStagingRoomData?.assignedTo || d.partialReadyToPickUpData?.assignedTo || d.partialPackagingData?.assignedTo || d.partialQualityCheckData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/payment-confirmation')) initialAssignedTo = d.partialPaymentConfirmationData?.assignedTo || d.partialStagingRoomData?.assignedTo || d.partialPackagingData?.assignedTo || d.partialQualityCheckData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                  else initialAssignedTo = d.partialData?.assignedTo || d.partialPrintingData?.assignedTo || '';
                } else if (isComplete) {
                  if (fromUrl.includes('/quality-check')) initialAssignedTo = d.completeQualityCheckData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/packaging')) initialAssignedTo = d.completePackagingData?.assignedTo || d.completeQualityCheckData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/staging-room')) initialAssignedTo = d.completeStagingRoomData?.assignedTo || d.completePackagingData?.assignedTo || d.completeQualityCheckData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/delivery-pending')) initialAssignedTo = d.completeDeliveryPendingData?.assignedTo || d.completeStagingRoomData?.assignedTo || d.completePackagingData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/delivered')) initialAssignedTo = d.completeDeliveredData?.assignedTo || d.completeDeliveryPendingData?.assignedTo || d.completeStagingRoomData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else if (fromUrl.includes('/customer-support')) initialAssignedTo = d.completeCustomerSupportData?.assignedTo || d.completeDeliveredData?.assignedTo || d.completeDeliveryPendingData?.assignedTo || d.completePrintingData?.assignedTo || '';
                  else initialAssignedTo = d.completeData?.assignedTo || d.completePrintingData?.assignedTo || '';
                } else {
                  // sample
                  if (fromUrl.includes('/ready-to-pick-up') || fromUrl.includes('/ready-to-pick')) initialAssignedTo = readyPickupData.assignedTo || printingData.assignedTo || '';
                  else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) initialAssignedTo = stagingGroundData.assignedTo || readyPickupData.assignedTo || printingData.assignedTo || '';
                  else if (fromUrl.includes('/customer-approval-awaiting')) initialAssignedTo = customerData.assignedTo || stagingGroundData.assignedTo || readyPickupData.assignedTo || printingData.assignedTo || '';
                  else initialAssignedTo = printingData.assignedTo || '';
                }
              }

              setStageForm({
                // Sample
                stageStatus: initialStageStatus,
                tshirtsOnHoldCount: printingData.tshirtsOnHoldCount !== undefined ? printingData.tshirtsOnHoldCount : '',
                logosOnHoldCount: printingData.logosOnHoldCount !== undefined ? printingData.logosOnHoldCount : '',
                stockSampleReceived: initialStockReceived,
                stockSampleNotReceivedCount: printingData.stockSampleNotReceivedCount || '',
                prodSampleReceived: initialProdReceived,
                prodSampleNotReceivedCount: printingData.prodSampleNotReceivedCount || '',
                logoReceived: d.productionHandoverData?.logoReceived || '',
                logoNotReceivedCount: d.productionHandoverData?.logoNotReceivedCount || '',
                itemPrinted: printingData.itemPrinted || 'yes',
                printedCount: printingData.printedCount !== undefined ? printingData.printedCount : (printingData.receivedCount || sampleCount),
                receivedCount: printingData.receivedCount || sampleCount,
                readyToPickupCount: readyPickupData.readyToPickupCount || readyPickupData.verifiedPickupCount || printingPickupCount,
                printingSampleReceived: initialPrintingReceived,
                printingSampleNotReceivedCount: readyPickupData.printingSampleNotReceivedCount || '',
                sampleRequirementMatch: readyPickupData.sampleRequirementMatch !== false,
                stagingCount: readyPickupData.readyToPickupCount || readyPickupData.verifiedPickupCount || printingPickupCount,
                readyToPickSampleReceived: initialReadyToPickReceived,
                readyToPickSampleNotReceivedCount: stagingGroundData.readyToPickSampleNotReceivedCount || '',
                rackNo: stagingGroundData.rackNo || stagingGroundData.stagedRackNumber || '',
                orderRequirementMatch: stagingGroundData.orderRequirementMatch !== false,
                customerApproved: initialCustomerApproved,
                customerRequirementsMatch: customerData.customerRequirementsMatch !== false,
                paymentStatus: initialPaymentStatus,
                partialQuantity: customerData.partialQuantity !== undefined ? customerData.partialQuantity : (d.stockTaskData?.batchQuantity || Math.floor((d.totalQuantity || totalQty || 100) / 2)),
                amountPaid: initialAmountReceived,
                amountReceived: initialAmountReceived,
                balanceRemaining: initialBalanceRemaining,
                paymentMode: customerData.paymentMode || 'Bank Transfer',
                paymentReferenceId: customerData.paymentReferenceId || '',

                // Partial
                partialPrintingStatus: d.partialPrintingData?.printingStatus || 'Complete',
                partialPrintedCount: d.partialPrintingData?.printedCount !== undefined ? d.partialPrintingData.printedCount : partialDefaultQty,
                partialQcStitchingVerified: d.partialQualityCheckData?.stitchingVerified !== undefined ? d.partialQualityCheckData.stitchingVerified : true,
                partialQcPrintCuringVerified: d.partialQualityCheckData?.printCuringVerified !== undefined ? d.partialQualityCheckData.printCuringVerified : true,
                partialQcColorConsistencyVerified: d.partialQualityCheckData?.colorConsistencyVerified !== undefined ? d.partialQualityCheckData.colorConsistencyVerified : true,
                partialQcPassedCount: d.partialQualityCheckData?.passedCount || partialDefaultQty,
                partialQcRejectedCount: d.partialQualityCheckData?.rejectedCount || 0,
                partialPackedCount: d.partialPackagingData?.packedCount || partialDefaultQty,
                partialPackagingPolybagsVerified: d.partialPackagingData?.polybagsVerified !== undefined ? d.partialPackagingData.polybagsVerified : true,
                partialPackagingBarcodesAffixed: d.partialPackagingData?.barcodesAffixed !== undefined ? d.partialPackagingData.barcodesAffixed : true,
                partialCartonCount: d.partialPackagingData?.cartonCount || 2,
                partialStagingBayStaged: d.partialStagingRoomData?.bayStaged !== undefined ? d.partialStagingRoomData.bayStaged : true,
                partialStagingCartonCountMatched: d.partialStagingRoomData?.cartonCountMatched !== undefined ? d.partialStagingRoomData.cartonCountMatched : true,
                partialStagingRack: (d.partialStagingRoomData?.stagedRackNumber && d.partialStagingRoomData.stagedRackNumber !== 'Rack P-04') ? d.partialStagingRoomData.stagedRackNumber : '',
                partialPaidFully: d.partialPaymentConfirmationData?.partialPaidFully !== undefined ? d.partialPaymentConfirmationData.partialPaidFully : 'yes',
                partialInvoiceNo: (d.partialPaymentConfirmationData?.invoiceNumber && !d.partialPaymentConfirmationData.invoiceNumber.startsWith('INV-PART') && d.partialPaymentConfirmationData.invoiceNumber !== `INV-${d.orderId}-P1`) ? d.partialPaymentConfirmationData.invoiceNumber : '',
                partialPaymentMode: d.partialPaymentConfirmationData?.paymentMode || 'Bank Transfer',
                partialAmountReceived: d.partialPaymentConfirmationData?.amountReceived !== undefined ? d.partialPaymentConfirmationData.amountReceived : (initialBalanceRemaining !== '' ? initialBalanceRemaining : Math.round((d.netAmount || 50000) * 0.5)),
                partialBalanceRemaining: d.partialPaymentConfirmationData?.balancePending !== undefined ? d.partialPaymentConfirmationData.balancePending : 0,

                // Complete
                completePrintingStatus: d.completePrintingData?.printingStatus || 'Complete',
                completePrintedCount: d.completePrintingData?.printedCount !== undefined ? d.completePrintingData.printedCount : completeDefaultQty,
                completeQcAuditCompleted: d.completeQualityCheckData?.auditCompleted !== undefined ? d.completeQualityCheckData.auditCompleted : true,
                completeQcZeroDefectSignoff: d.completeQualityCheckData?.zeroDefectSignoff !== undefined ? d.completeQualityCheckData.zeroDefectSignoff : true,
                completeQcPassedCount: d.completeQualityCheckData?.passedCount !== undefined ? d.completeQualityCheckData.passedCount : completeDefaultQty,
                completeQcRejectedCount: d.completeQualityCheckData?.rejectedCount || 0,
                completeMasterCartonsCount: d.completePackagingData?.masterCartonsCount || 4,
                completeUnitsPacked: d.completePackagingData?.totalUnitsPacked !== undefined ? d.completePackagingData.totalUnitsPacked : completeDefaultQty,
                completeStagingBayStaged: d.completeStagingRoomData?.bayStaged !== undefined ? d.completeStagingRoomData.bayStaged : true,
                completeStagingCartonCountMatched: d.completeStagingRoomData?.cartonCountMatched !== undefined ? d.completeStagingRoomData.cartonCountMatched : true,
                completeStagingRack: d.completeStagingRoomData?.stagedRackNumber || '',
                completeDeliveryAddress: getResolvedDeliveryAddress(d),
                completeCourierName: d.completeDeliveryPendingData?.courierName || '',
                completeTrackingNumber: d.completeDeliveryPendingData?.trackingNumber || '',
                completeDispatchDate: d.completeDeliveryPendingData?.dispatchDate || '',
                completeDriverPhone: d.completeDeliveryPendingData?.driverPhone || '',
                completeDeliveryDate: d.completeDeliveredData?.deliveredDate || d.completeDeliveryPendingData?.dispatchDate || new Date().toISOString().split('T')[0],
                completeReceivedBy: d.completeDeliveredData?.receivedBy || '',
                completeRecipientPhone: d.completeDeliveredData?.recipientContact || '',
                completePodNumber: d.completeDeliveredData?.podNumber || '',
                completeClientRating: d.completeCustomerSupportData?.clientRating || 5,
                completeSupportResolution: d.completeCustomerSupportData?.supportResolutionStatus || 'Delivered & Client Fully Satisfied',
                completeClientFeedback: d.completeCustomerSupportData?.feedbackNotes || 'Sample and bulk garments matched our exact specifications. Excellent delivery!',

                note: stageNote,
                assignedTo: initialAssignedTo,
                coordLogoCuttingAttachments: getStageAttachmentList(
                  d.productionHandoverData,
                  getBatchKey(d),
                  'logoCuttingToPrinting'
                ),
                readyToPickUpAttachments: Array.isArray(readyPickupData.attachments)
                  ? readyPickupData.attachments
                  : [],

                // Embroidery
                embroideryPendingReasonFlag: d.embroideryPendingDispatchData?.hasPendingReason || '',
                embroideryPendingReasonDesc: d.embroideryPendingDispatchData?.reasonDescription || '',
                embroideryPendingDispatchAttachments: Array.isArray(d.embroideryPendingDispatchData?.attachments)
                  ? d.embroideryPendingDispatchData.attachments
                  : [],
                embroideryStockDispatched: d.embroideryStockDispatchData?.dispatched || '',
                embroideryStockModeOfDelivery: d.embroideryStockDispatchData?.modeOfDelivery || '',
                embroideryStockQuantityDispatched:
                  d.embroideryStockDispatchData?.quantityDispatched !== undefined &&
                    d.embroideryStockDispatchData?.quantityDispatched !== null &&
                    Number(d.embroideryStockDispatchData.quantityDispatched) > 0
                    ? String(d.embroideryStockDispatchData.quantityDispatched)
                    : '',
                embroideryStockDispatchDate: d.embroideryStockDispatchData?.dispatchDate || new Date().toISOString().split('T')[0],
                embroideryStockDispatchAttachments: Array.isArray(d.embroideryStockDispatchData?.attachments)
                  ? d.embroideryStockDispatchData.attachments
                  : [],
                embroideryVendorReceived: d.embroideryVendorReceivedData?.received || '',
                embroideryVendorReceivedAttachments: Array.isArray(d.embroideryVendorReceivedData?.attachments)
                  ? d.embroideryVendorReceivedData.attachments
                  : [],
                embroideryVendorDispatchedToStaging: d.embroideryVendorDispatchData?.dispatchedToStaging || '',
                embroideryStagingQtyReceived:
                  d.embroideryVendorDispatchData?.qtyReceived !== undefined
                    ? String(d.embroideryVendorDispatchData.qtyReceived)
                    : '0',
                embroideryStagingQtyNotReceived:
                  d.embroideryVendorDispatchData?.qtyNotReceived !== undefined
                    ? String(d.embroideryVendorDispatchData.qtyNotReceived)
                    : '0',
                embroideryVendorDispatchAttachments: Array.isArray(d.embroideryVendorDispatchData?.attachments)
                  ? d.embroideryVendorDispatchData.attachments
                  : [],
              });
              const q = (d.query || 'lead').toLowerCase();
              setQuery(q);
              setQueryStatus(d.queryStatus || '');
              setOrderStage(d.orderStage || 'sample');
              setSubStage(d.subStage || 'order');
              setItems(d.items || []);
              setFormData({
                createdOn: d.createdOn || (d.createdAt ? new Date(d.createdAt).toISOString().split('T')[0] : '') || new Date().toISOString().split('T')[0],
                employeeName: d.employeeName || '',
                backupEmployee: d.backupEmployee || '',
                source: d.source || '',
                companyName: d.companyName || '',
                clientName: d.clientName || '',
                companyAddress: d.companyAddress || '',
                state: d.state ? String(d.state).toUpperCase() : '',
                pincode: d.pincode || '',
                phoneNumber: d.phoneNumber || '',
                repeatedOrder: d.repeatedOrder || 'No',
                scheduleDate: d.scheduleDate || '',
                scheduleTime: d.scheduleTime || '',
                additionalNote: d.additionalNote || '',
                orderId: d.orderId || '',
                logoDesign: d.logoDesign || d.attachment || '',
                logoDesignName: d.logoDesignName || d.attachmentName || '',
                logoDesignFiles: Array.isArray(d.logoDesignFiles) && d.logoDesignFiles.length > 0
                  ? d.logoDesignFiles
                  : (d.logoDesign || d.attachment ? [{ data: d.logoDesign || d.attachment, name: d.logoDesignName || d.attachmentName || 'File 1' }] : []),
                digitalDesign: d.digitalDesign || '',
                digitalDesignName: d.digitalDesignName || '',
                digitalDesignFiles: Array.isArray(d.digitalDesignFiles) && d.digitalDesignFiles.length > 0
                  ? d.digitalDesignFiles
                  : (d.digitalDesign ? [{ data: d.digitalDesign, name: d.digitalDesignName || 'File 1' }] : []),
                attachment: d.attachment || d.logoDesign || '',
                attachmentName: d.attachmentName || d.logoDesignName || '',
                logoName: d.logoName || '',
                totalQuantity: d.totalQuantity || '',
                totalAmount: d.totalAmount || '',
                gst: d.gst || '',
                netAmount: d.netAmount || '',
                advanceAmount: d.advanceAmount || '',
                pendingAmount: d.pendingAmount || '',
                deliveryDate: d.deliveryDate ? (d.deliveryDate.includes('T') ? d.deliveryDate.split('T')[0] : d.deliveryDate) : getDefaultDeliveryDate(),
                urgency: d.urgency || '',
                modeOfDelivery: d.modeOfDelivery || '',
              });
              setIsSubmitted(q === 'order');
              if (!d.orderId) {
                api.get('/api/leads/next-order-id')
                  .then((idRes) => {
                    if (idRes.data?.nextOrderId) {
                      setFormData((prev) => ({
                        ...prev,
                        orderId: prev.orderId || idRes.data.nextOrderId,
                      }));
                    }
                  })
                  .catch(() => { });
              }
            }
          })
          .catch((err) => console.error('Error loading lead for edit:', err));
      } else {
        setOrderApprovalData(null);
        setQuery('lead');
        setQueryStatus('');
        setOrderStage('sample');
        setSubStage('order');
        setItems([]);
        setIsSubmitted(false);
        setIsEditing(false);
        setPhoneTouched(false);
        setFormData({
          createdOn: new Date().toISOString().split('T')[0],
          employeeName: currentUser?.name || '',
          backupEmployee: '',
          source: '',
          companyName: '',
          clientName: '',
          companyAddress: '',
          state: '',
          pincode: '',
          phoneNumber: '',
          repeatedOrder: 'No',
          scheduleDate: '',
          scheduleTime: '',
          additionalNote: '',
          orderId: '',
          logoDesign: '',
          logoDesignName: '',
          logoDesignFiles: [],
          digitalDesign: '',
          digitalDesignName: '',
          digitalDesignFiles: [],
          attachment: '',
          attachmentName: '',
          logoName: '',
          totalQuantity: '',
          totalAmount: '',
          gst: '',
          netAmount: '',
          advanceAmount: '',
          pendingAmount: '',
          deliveryDate: getDefaultDeliveryDate(),
          urgency: '',
          modeOfDelivery: '',
        });
        api.get('/api/leads/next-order-id')
          .then((res) => {
            if (res.data?.nextOrderId) {
              setFormData((prev) => ({
                ...prev,
                orderId: res.data.nextOrderId,
              }));
            }
          })
          .catch(() => { });
      }
    }
  }, [location.pathname, editId, searchParams.get('mode')]);

  // Fetch leads list for stage and sub-stage table visibility (skip redundant full-list fetch when opening single order form)
  useEffect(() => {
    if (location.pathname === '/order/create-lead' && leadsList.length > 0) {
      setLoadingLeads(false);
      setIsLeadsLoading(false);
      return;
    }
    setLoadingLeads((prev) => (leadsList.length === 0 ? true : prev));
    api.get('/api/leads')
      .then((res) => {
        if (res.data?.data) {
          setLeadsList(res.data.data);
          try {
            sessionStorage.setItem("omission_cached_leads", JSON.stringify(res.data.data));
          } catch (_) { }
        }
      })
      .catch((err) => console.error('Error fetching leads:', err))
      .finally(() => { setLoadingLeads(false); setIsLeadsLoading(false); });
  }, [location.pathname]);

  useEffect(() => {
    if (location.pathname === '/order/create-lead' && !searchParams.get('mode') && !editId) {
      setShowCreateForm(false);
    }
  }, [location.pathname, searchParams, editId]);

  // Auto-calculate Total Quantity and Total Amount from Add Item rows
  useEffect(() => {
    const isOrder = (query || '').toLowerCase().trim() === 'order';
    if (!isOrder && items.length === 0) return;

    const hasAnyItemPrice = items.some(
      (it) => it.pricePerPiece !== undefined && it.pricePerPiece !== '' && Number(it.pricePerPiece) > 0
    );
    if (editId && !isEditing && !isEditingItems && !hasAnyItemPrice) {
      return;
    }

    if (items.length === 0) {
      setFormData((prev) => {
        if (prev.totalQuantity === '' && prev.totalAmount === '') return prev;
        return { ...prev, totalQuantity: '', totalAmount: '' };
      });
      return;
    }

    const calculatedQty = items.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0), 0);
    const calculatedTotal = Math.round(
      items.reduce((sum, it) => sum + ((parseFloat(it.quantity) || 0) * (parseFloat(it.pricePerPiece) || 0)), 0) * 100
    ) / 100;

    setFormData((prev) => {
      if (
        Number(prev.totalQuantity) === calculatedQty &&
        prev.totalQuantity !== '' &&
        Number(prev.totalAmount) === calculatedTotal &&
        prev.totalAmount !== ''
      ) {
        return prev;
      }
      return {
        ...prev,
        totalQuantity: calculatedQty,
        totalAmount: calculatedTotal,
      };
    });
  }, [items, query, editId, isEditing, isEditingItems]);

  // Auto-calculate Net Amount = Total Amount + (Total Amount * (GST / 100))
  useEffect(() => {
    if (formData.totalAmount !== '') {
      const total = parseFloat(formData.totalAmount);
      const gstPercent = parseFloat(formData.gst) || 0;
      if (!isNaN(total)) {
        const calculatedNet = Math.round((total + (total * (gstPercent / 100))) * 100) / 100;
        setFormData((prev) => {
          if (Number(prev.netAmount) === calculatedNet && prev.netAmount !== '') return prev;
          return { ...prev, netAmount: calculatedNet };
        });
      }
    } else {
      setFormData((prev) => (prev.netAmount === '' ? prev : { ...prev, netAmount: '' }));
    }
  }, [formData.totalAmount, formData.gst]);

  // Auto-calculate Pending Amount:
  // If GST entered: pendingAmount = netAmount - advanceAmount
  // If GST not entered: pendingAmount = totalAmount - advanceAmount
  useEffect(() => {
    if (formData.totalAmount !== '') {
      const total = parseFloat(formData.totalAmount);
      if (isNaN(total)) return;

      const hasGst = formData.gst !== '' && !isNaN(parseFloat(formData.gst));
      const advance = parseFloat(formData.advanceAmount) || 0;

      let baseAmount = total;
      if (hasGst) {
        if (formData.netAmount !== '' && !isNaN(parseFloat(formData.netAmount))) {
          baseAmount = parseFloat(formData.netAmount);
        } else {
          const gstPercent = parseFloat(formData.gst) || 0;
          baseAmount = Math.round((total + (total * (gstPercent / 100))) * 100) / 100;
        }
      }

      const calculatedPending = Math.round((baseAmount - advance) * 100) / 100;
      setFormData((prev) => {
        if (Number(prev.pendingAmount) === calculatedPending && prev.pendingAmount !== '') return prev;
        return { ...prev, pendingAmount: calculatedPending };
      });
    } else {
      setFormData((prev) => (prev.pendingAmount === '' ? prev : { ...prev, pendingAmount: '' }));
    }
  }, [formData.totalAmount, formData.netAmount, formData.gst, formData.advanceAmount]);

  const getActiveDefinition = () => {
    if (orderStage) {
      const os = orderStage.toLowerCase().trim();
      if (['sample', 'partial', 'complete'].includes(os)) return os;
    }

    const stageParam = (searchParams.get('stage') || '').toLowerCase().trim();
    if (['sample', 'partial', 'complete'].includes(stageParam)) return stageParam;

    const from = searchParams.get('from') || '';
    if (from) {
      if (from.includes('/order/sample') || from.includes('/sample/')) return 'sample';
      if (from.includes('/order/partial') || from.includes('/partial/')) return 'partial';
      if (from.includes('/order/complete') || from.includes('/complete/')) return 'complete';
    }

    if (orderApprovalData?.orderStage) {
      const os = orderApprovalData.orderStage.toLowerCase().trim();
      if (['sample', 'partial', 'complete'].includes(os)) return os;
    }
    if (location.pathname.startsWith('/order/embroidery/sample') || location.pathname.includes('/order/sample') || location.pathname.includes('/sample/')) return 'sample';
    if (location.pathname.includes('/order/partial') || location.pathname.includes('/partial/')) return 'partial';
    if (location.pathname.includes('/order/complete') || location.pathname.includes('/complete/')) return 'complete';
    if (editId) return 'sample';
    return '';
  };

  const getCurrentStages = () => {
    const isEmbroideryUrl =
      location.pathname.startsWith('/order/embroidery') ||
      searchParams.get('from')?.startsWith('/order/embroidery') ||
      isOrderEmbroidery(orderApprovalData);
    if (isEmbroideryUrl) {
      return EMBROIDERY_SAMPLE_STAGES;
    }
    const activeDef = getActiveDefinition();
    if (activeDef === 'sample') {
      return SAMPLE_STAGES;
    }
    if (activeDef === 'partial') {
      return PARTIAL_STAGES;
    }
    if (activeDef === 'complete') {
      return COMPLETE_STAGES;
    }
    return FULL_ORDER_STAGES;
  };

  useEffect(() => {
    if (editId) {
      const activeStages = getCurrentStages();
      const fromUrl = searchParams.get('from') || '';
      const fromSubMatch = fromUrl.match(/\/order\/(?:(?:dtf|embroidery)\/)?(?:sample|partial|complete)\/([a-z0-9-]+)/);
      const fromSub = fromSubMatch && fromSubMatch[1] ? fromSubMatch[1].toLowerCase() : '';
      const currentSub = (
        (fromSub && fromSub !== 'all' ? fromSub : '') ||
        subStage ||
        orderApprovalData?.subStage ||
        ''
      )
        .toLowerCase()
        .replace(/\s+/g, '-');
      if (currentSub) {
        const matched = activeStages.find(s => {
          const sSlug = s.toLowerCase().replace(/\s+/g, '-');
          if (sSlug === currentSub) return true;
          if ((currentSub === 'order' || currentSub === 'new' || currentSub === 'leads') && s === 'Review') return true;
          if (activeStages === EMBROIDERY_SAMPLE_STAGES && currentSub === 'delivery-pending' && s === 'Ready to Deliver') return true;
          if (activeStages === EMBROIDERY_SAMPLE_STAGES && (currentSub === 'vendor-dispatch-at-staging-room' || currentSub === 'vendor-dispatch' || currentSub === 'staging-room') && s === 'Received at Staging Room') return true;
          if (activeStages === COMPLETE_STAGES && currentSub === 'dtf-pending' && s === 'Stock') return true;
          if (currentSub === 'completed-orders' && s === 'Customer Support') return true;
          return false;
        });
        if (matched) {
          setSelectedStage(matched);
          return;
        }
      }
      if (activeStages && activeStages.length > 0) {
        setSelectedStage(activeStages[0]);
      }
    } else if (STAGE_ROUTE_MAP[location.pathname]) {
      setSelectedStage(STAGE_ROUTE_MAP[location.pathname]);
    } else {
      const currentStages = getCurrentStages();
      if (currentStages && currentStages.length > 0) {
        setSelectedStage(currentStages[0]);
      }
    }
  }, [location.pathname, location.search, editId, subStage, orderStage, orderApprovalData?.subStage, orderApprovalData?.orderStage, orderApprovalData?.printingType]);

  const renderDefinitionBar = () => {
    const isEmbroideryContext =
      location.pathname.startsWith('/order/embroidery') ||
      (searchParams.get('from') || '').startsWith('/order/embroidery') ||
      isOrderEmbroidery(orderApprovalData);
    if (isEmbroideryContext) return null;
    const currentDefinition = getActiveDefinition();
    if (!currentDefinition) return null;

    return (
      <div className="change-mgmt-wrapper definition-bar-wrapper">
        <div className="change-mgmt-track" role="tablist" aria-label="Definition Bar">
          {ORDER_DEFINITIONS.map((def) => {
            const isActive = currentDefinition === def.slug;
            return (
              <div
                key={def.slug}
                role="tab"
                aria-selected={isActive}
                className={`change-mgmt-step definition-step is-static ${isActive ? 'active' : ''}`}
                style={{ cursor: 'default', pointerEvents: 'none' }}
                title={`Definition: ${def.label}`}
              >
                <span className="step-label">{def.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const getActiveLifecycleStages = () => {
    const activeDef = getActiveDefinition();
    const isEmb =
      isOrderEmbroidery(orderApprovalData) ||
      location.pathname.startsWith('/order/embroidery') ||
      (searchParams.get('from') || '').startsWith('/order/embroidery');

    if (editId && orderApprovalData && !isEmb) {
      const currentSub = (orderApprovalData.subStage || subStage || '')
        .toLowerCase()
        .trim()
        .replace(/\s+/g, '-');

      const isPrePrintingSub = [
        'dtf-pending',
        'dtf',
        'dtf-pending-workspace',
        'stock',
        'ready-to-pick',
        'ready-to-pickup',
      ].includes(currentSub);

      const isStockApproved =
        orderApprovalData.stockTaskStage === 'completed' &&
        orderApprovalData.stockApproval?.status === 'Approved';
      const isStockHandoverDone = orderApprovalData.stockHandoverComplete === true;

      if (activeDef === 'complete') {
        const isCompletePrePrinting =
          isPrePrintingSub ||
          (currentSub === 'order' && orderApprovalData.leadApproval?.status === 'Approved');
        if (isCompletePrePrinting) {
          if (!isStockApproved || !isStockHandoverDone) {
            return new Set(['Stock']);
          }
          return new Set(['Printing']);
        }
      } else if (activeDef === 'sample' || activeDef === 'partial') {
        if (isPrePrintingSub) {
          const isProdApproved =
            orderApprovalData.productionTaskStage === 'completed' &&
            orderApprovalData.productionApproval?.status === 'Approved';
          const isProdHandoverDone = orderApprovalData.productionHandoverComplete === true;

          if (!isProdApproved && !isStockApproved) {
            return new Set(['DTF Pending', 'Stock']);
          }
          if (isProdApproved && !isStockApproved) {
            return new Set(['Stock']);
          }
          if (!isProdApproved && isStockApproved) {
            return new Set(['DTF Pending']);
          }

          // Both DTF and Stock have approved their tasks
          if (isProdHandoverDone && isStockHandoverDone) {
            return new Set(['Printing']);
          }

          // Waiting on Coordinator: highlight whichever of DTF Pending or Stock was approved last
          const getApprovalMs = (approvalObj, logMatcher) => {
            if (approvalObj?.updatedAt) {
              const ms = new Date(approvalObj.updatedAt).getTime();
              if (!Number.isNaN(ms) && ms > 0) return ms;
            }
            const logs = Array.isArray(orderApprovalData.activityLogs) ? orderApprovalData.activityLogs : [];
            let latest = 0;
            logs.forEach((lg) => {
              if (logMatcher.test(String(lg?.action || '')) && lg?.timestamp) {
                const t = new Date(lg.timestamp).getTime();
                if (!Number.isNaN(t) && t > latest) latest = t;
              }
            });
            return latest;
          };

          const prodMs = getApprovalMs(orderApprovalData.productionApproval, /Task 2|Production.*Approved/i);
          const stockMs = getApprovalMs(orderApprovalData.stockApproval, /Task 1|Stock Room Approved/i);
          return prodMs >= stockMs ? new Set(['DTF Pending']) : new Set(['Stock']);
        }
      }
    }

    return new Set(selectedStage ? [selectedStage] : []);
  };

  const renderChangeManagementBar = () => {
    const stages = getCurrentStages();
    const activeStagesSet = getActiveLifecycleStages();
    return (
      <div className="change-mgmt-wrapper">
        <div className="change-mgmt-track" role="tablist" aria-label="Order Lifecycle Stages">
          {stages.map((stage) => {
            const isActive = activeStagesSet.has(stage);
            return (
              <div
                key={stage}
                role="tab"
                aria-selected={isActive}
                className={`change-mgmt-step is-static ${isActive ? 'active' : ''}`}
                style={{ cursor: 'default', pointerEvents: 'none' }}
                title={`Stage: ${stage}`}
              >
                <span className="step-label">{stage}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const handleBackToLeadsList = () => {
    setShowCreateForm(false);
    navigate('/order/create-lead');
  };

  const handleOpenCreateLead = () => {
    setIsSubmitted(false);
    setIsEditing(false);
    setOrderApprovalData(null);
    setItems([]);
    setQuery('lead');
    setQueryStatus('');
    setOrderStage('sample');
    setSubStage('order');
    setPhoneTouched(false);

    let maxNumber = 0;
    leadsList.forEach((l) => {
      if (l.orderId) {
        const match = l.orderId.match(/^ORD(\d+)$/i);
        if (match) {
          const num = parseInt(match[1], 10);
          if (!isNaN(num) && num > maxNumber) {
            maxNumber = num;
          }
        }
      }
    });
    const calculatedId = maxNumber > 0 ? `ORD${String(maxNumber + 1).padStart(5, '0')}` : '';

    setFormData({
      createdOn: new Date().toISOString().split('T')[0],
      employeeName: currentUser?.name || '',
      backupEmployee: '',
      source: '',
      companyName: '',
      clientName: '',
      companyAddress: '',
      state: '',
      pincode: '',
      phoneNumber: '',
      repeatedOrder: 'No',
      scheduleDate: '',
      scheduleTime: '',
      additionalNote: '',
      orderId: calculatedId,
      logoDesign: '',
      logoDesignName: '',
      logoDesignFiles: [],
      digitalDesign: '',
      digitalDesignName: '',
      digitalDesignFiles: [],
      attachment: '',
      attachmentName: '',
      logoName: '',
      totalAmount: '',
      gst: '',
      netAmount: '',
      advanceAmount: '',
      pendingAmount: '',
      urgency: '',
      deliveryDate: getDefaultDeliveryDate(),
      modeOfDelivery: '',
      totalQuantity: '',
      printingType: '',
      fabric: '',
      size: '',
      color: '',
      colorHex: '#3b82f6',
      notes: '',
      unit: 'pcs',
    });

    api.get('/api/leads/next-order-id')
      .then((res) => {
        if (res.data?.nextOrderId) {
          setFormData((prev) => ({
            ...prev,
            orderId: res.data.nextOrderId,
          }));
        }
      })
      .catch(() => { });

    setShowCreateForm(true);
    navigate('/order/create-lead?mode=new');
  };

  const handleBackToOrder = () => {
    const from = searchParams.get('from');
    if (from) {
      navigate(from);
    } else if ((query || '').toLowerCase().trim() === 'lead') {
      setShowCreateForm(false);
      navigate('/order/create-lead');
    } else if (isLeadManager) {
      navigate('/approvals');
    } else if (subStage === 'completed-orders') {
      navigate('/order/completed-orders');
    } else if (isOrderEmbroidery(orderApprovalData || { printingType: formData?.printingType, items })) {
      const target = subStage ? subStage.replace(/\s+/g, '-') : 'order';
      navigate(`/order/embroidery/sample/${target}`);
    } else if (subStage === 'customer-support') {
      navigate('/order/customer-support');
    } else if (orderStage) {
      const target = subStage ? subStage.replace(/\s+/g, '-') : 'order';
      navigate(`/order/${orderStage}/${target}`);
    } else {
      setShowCreateForm(false);
      navigate('/order/create-lead');
    }
  };

  const handlePreviousPage = () => {
    const returnTo = searchParams.get('returnTo');
    if (returnTo) {
      navigate(returnTo);
      return;
    }
    const from = searchParams.get('from');
    if (from) {
      navigate(from);
      return;
    }
    if (
      isCoordinator &&
      (location.pathname === '/order/sample/coord-total' ||
        location.pathname === '/order/sample/ready-to-pick-production' ||
        location.pathname === '/order/sample/ready-to-pick-up' ||
        location.pathname === '/order/partial/coord-total' ||
        location.pathname === '/order/partial/ready-to-pick-production' ||
        location.pathname === '/order/partial/ready-to-pick-up')
    ) {
      navigate('/');
      return;
    }
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (isFormSavingRef.current) return;
    if (isLeadManager && editId) {
      alert('Lead Manager cannot edit order forms.');
      return;
    }
    const phone = (formData.phoneNumber || '').trim();
    if (!/^\d{10}$/.test(phone)) {
      setPhoneTouched(true);
      alert('Phone number must be of 10 digits.');
      return;
    }
    const isLeadMode = (query || '').toLowerCase().trim() === 'lead';
    const action = e.nativeEvent?.submitter?.name || (isLeadMode ? 'save' : undefined);
    if (action === 'save') {
      try {
        isFormSavingRef.current = true;
        setIsFormSaving(true);
        const wasLeadBefore = !editId || (orderApprovalData?.query || 'lead').toLowerCase().trim() !== 'order';
        const isLeadQuery = (query || 'lead').toLowerCase().trim() === 'lead' || (wasLeadBefore && !isSubmitted);
        const currentEmpName = formData.employeeName || (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || 'Sales Executive'));
        const payload = {
          ...formData,
          employeeName: currentEmpName,
          createdBy: currentUser?.id || 'sales',
          performedBy: currentUser?.name || currentEmpName,
          performedByRole: currentUser?.role || 'Sales Executive',
          performedById: currentUser?.id || 'sales',
          logAction: editId
            ? (isLeadQuery ? 'Lead Edited & Saved (Draft)' : 'Order Edited & Saved (Draft)')
            : (isLeadQuery ? 'Lead Created & Saved (Draft)' : 'Order Created & Saved (Draft)'),
          action: 'save',
          isDraft: true,
          query: isLeadQuery ? 'lead' : 'order',
          queryStatus,
          orderStage: isLeadQuery ? '' : (orderStage || 'sample'),
          subStage: isLeadQuery ? 'leads' : (subStage || 'order'),
          approvalStatus: isLeadQuery ? 'Lead' : 'Draft',
          leadApproval: isLeadQuery ? { status: 'Not Applicable', note: '', author: '' } : { status: 'Draft', note: '', author: '' },
          items,
        };
        if (editId) payload._id = editId;
        const res = await api.post('/api/leads', payload);
        if (res.data?.data) {
          const savedRec = res.data.data;
          setLeadsList((prev) => {
            const exists = prev.some((l) => l._id === savedRec._id);
            return exists ? prev.map((l) => (l._id === savedRec._id ? savedRec : l)) : [savedRec, ...prev];
          });
        }
        alert(isLeadQuery ? 'Lead saved in draft successfully!' : 'Order saved as draft successfully!');
        const from = searchParams.get('from');
        if (from) {
          navigate(from);
        } else if (isLeadQuery) {
          setShowCreateForm(false);
          navigate('/order/create-lead');
        } else if (orderStage) {
          const target = !subStage || subStage === 'new' || subStage === 'leads' ? 'order' : subStage.replace(/\s+/g, '-');
          const isEmbForm = isOrderEmbroidery({ printingType: formData.printingType, items });
          navigate(isEmbForm ? `/order/embroidery/sample/${target}` : `/order/${orderStage}/${target}`);
        } else {
          setShowCreateForm(false);
          navigate('/order/create-lead');
        }
      } catch (err) {
        console.error('Error saving lead:', err);
        alert('Failed to save lead: ' + (err.response?.data?.message || err.message));
      } finally {
        isFormSavingRef.current = false;
        setIsFormSaving(false);
      }
    } else if (action === 'submit' && !isLeadMode) {
      if (
        !(formData.companyName || '').trim() ||
        !(formData.clientName || '').trim() ||
        !(formData.companyAddress || '').trim() ||
        !(formData.state || '').trim()
      ) {
        alert('Please fill in all mandatory fields: Company Name, Client Name, Company Address, and State.');
        return;
      }
      if ((query || '').toLowerCase().trim() !== 'order') {
        setQuery('order');
      }
      if (!orderStage) {
        setOrderStage('sample');
      }
      if (!subStage || subStage === 'leads' || subStage === 'new') {
        setSubStage('order');
      }
      setIsSubmitted(true);
      if (!formData.orderId) {
        let maxNumber = 0;
        leadsList.forEach((l) => {
          if (l.orderId) {
            const match = l.orderId.match(/^ORD(\d+)$/i);
            if (match) {
              const num = parseInt(match[1], 10);
              if (!isNaN(num) && num > maxNumber) {
                maxNumber = num;
              }
            }
          }
        });
        const generatedId = `ORD${String(maxNumber + 1).padStart(5, '0')}`;
        setFormData((prev) => ({
          ...prev,
          orderId: prev.orderId || generatedId,
        }));
        api.get('/api/leads/next-order-id')
          .then((res) => {
            if (res.data?.nextOrderId) {
              setFormData((prev) => ({
                ...prev,
                orderId: res.data.nextOrderId,
              }));
            }
          })
          .catch(() => { });
      }
      setTimeout(() => {
        orderInfoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleOrderSubmit = async () => {
    if (isFormSavingRef.current) return;
    if (editId) {
      await handleSaveExistingOrder('submit');
      return;
    }
    const phone = (formData.phoneNumber || '').trim();
    if (!/^\d{10}$/.test(phone)) {
      setPhoneTouched(true);
      alert('Phone number must be of 10 digits.');
      return;
    }

    if (
      !(formData.companyName || '').trim() ||
      !(formData.clientName || '').trim() ||
      !(formData.companyAddress || '').trim() ||
      !(formData.state || '').trim()
    ) {
      alert('Please fill in all mandatory fields: Company Name, Client Name, Company Address, and State.');
      return;
    }

    const totalQty = Number(formData.totalQuantity);
    if (!formData.totalQuantity || isNaN(totalQty) || totalQty <= 0) {
      alert('Please enter a valid Total Quantity (pcs).');
      return;
    }

    if (
      formData.totalAmount === '' ||
      formData.netAmount === '' ||
      formData.advanceAmount === '' ||
      formData.pendingAmount === '' ||
      !(formData.urgency || '').trim() ||
      !(formData.deliveryDate || '').trim()
    ) {
      alert('Please fill in all mandatory Order Information fields (Total Amount, Net Amount, Advance Amount, Pending Amount, Urgency, and Delivery Date).');
      return;
    }

    const hasLogoDesign =
      (Array.isArray(formData.logoDesignFiles) && formData.logoDesignFiles.length > 0) ||
      Boolean(formData.logoDesign) ||
      Boolean(formData.attachment);
    if (!hasLogoDesign) {
      alert('Please upload Logo Design attachment (mandatory).');
      return;
    }

    const hasDigitalDesign =
      (Array.isArray(formData.digitalDesignFiles) && formData.digitalDesignFiles.length > 0) ||
      Boolean(formData.digitalDesign);
    if (!hasDigitalDesign) {
      alert('Please upload Digital Design attachment (mandatory).');
      return;
    }

    if (!validateOrderItems(items)) {
      return;
    }
    try {
      isFormSavingRef.current = true;
      setIsFormSaving(true);
      let finalOrderId = formData.orderId;
      if (!finalOrderId) {
        try {
          const idRes = await api.get('/api/leads/next-order-id');
          if (idRes.data?.nextOrderId) finalOrderId = idRes.data.nextOrderId;
        } catch (_) { }
      }
      const currentEmpName = formData.employeeName || (currentUser?.name || 'Sales Executive');
      const payload = {
        employeeName: currentEmpName,
        createdBy: currentUser?.id || 'sales',
        performedBy: currentUser?.name || currentEmpName,
        performedByRole: currentUser?.role || 'Sales Executive',
        performedById: currentUser?.id || 'sales',
        logAction: 'Order Created & Submitted',
        action: 'submit',
        isDraft: false,
        query: 'order',
        queryStatus,
        orderStage: orderStage || 'sample',
        subStage: subStage || 'order',
        ...formData,
        orderId: finalOrderId || formData.orderId,
        items,
        approvalStatus: 'Pending',
        leadApproval: {
          status: 'Pending',
          note: '',
          author: '',
          resubmittedAt: null,
        },
      };
      await api.post('/api/leads', payload);
      alert('Order submitted successfully!\nSent to Lead Manager for approval.');
      setIsSubmitted(false);
      setItems([]);
      setQuery('lead');
      setQueryStatus('');
      setOrderStage('sample');
      setSubStage('order');
      setPhoneTouched(false);
      if (formRef.current) formRef.current.reset();

      const from = searchParams.get('from');
      const isEmbCreated = isOrderEmbroidery({ printingType: formData.printingType, items });
      if (from) {
        navigate(from);
      } else if (isEmbCreated) {
        const target = !subStage || subStage === 'new' || subStage === 'leads' ? 'order' : subStage.replace(/\s+/g, '-');
        navigate(`/order/embroidery/sample/${target}`);
      } else if (orderStage && subStage) {
        const target = subStage === 'new' || subStage === 'leads' ? 'order' : subStage.replace(/\s+/g, '-');
        navigate(`/order/${orderStage}/${target}`);
      } else {
        navigate('/order/sample/order');
      }
    } catch (err) {
      console.error('Error submitting order:', err);
      alert('Failed to submit order: ' + (err.response?.data?.message || err.message));
    } finally {
      isFormSavingRef.current = false;
      setIsFormSaving(false);
    }
  };

  const isTshirt = (it) => {
    if (it.itemType === 't-shirt') return true;
    if (it.itemType === 'others') return false;
    const t = (it.item || '').toLowerCase().trim();
    return ['t-shirt', 't shirt', 'tshirt'].includes(t);
  };


  const getSelectedItemConfig = (it) => {
    if (!it) return null;
    if (it.itemType === 'others') return null;
    const itemName = (it.item || it.itemType || '').trim().toLowerCase();
    if (!itemName) return null;
    return masterItems.find(
      (m) => (m.name || '').trim().toLowerCase() === itemName
    ) || null;
  };

  const getItemSelectValue = (it) => {
    if (!it) return '';
    if (it.itemType === 'others') return 'others';
    const itemName = (it.item || it.itemType || '').trim();
    if (!itemName) return '';
    const match = masterItems.find(
      (m) => m.name.toLowerCase() === itemName.toLowerCase()
    );
    if (match) return match.name;
    return 'others';
  };

  const formatPrintingType = (pt) => {
    if (!pt) return '-';
    const s = String(pt).trim();
    if (s.toLowerCase() === 'dtf') return 'DTF';
    if (s.toLowerCase() === 'sublimation') return 'Sublimation';
    if (s.toLowerCase() === 'embroidery') return 'Embroidery';
    return s;
  };

  const isCatalogItem = (it) => {
    if (!it) return false;
    if (it.itemType === 'others') return false;
    if (isTshirt(it)) return true;
    const itemName = (it.item || it.itemType || '').trim().toLowerCase();
    if (!itemName) return false;
    return (masterItems || []).some((m) => (m?.name || '').trim().toLowerCase() === itemName);
  };

  const validateOrderItems = (itemsList) => {
    if (!itemsList || itemsList.length === 0) {
      alert('Please add at least one item using "Add Item".');
      return false;
    }

    for (let i = 0; i < itemsList.length; i++) {
      const it = itemsList[i];
      const itemVal = (it.item || it.enterItem || '').trim();
      const hasFabric = (it.fabric || '').trim().length > 0;
      const hasQty = it.quantity !== undefined && it.quantity !== '' && !isNaN(Number(it.quantity)) && Number(it.quantity) > 0;
      const hasPrice = it.pricePerPiece !== undefined && it.pricePerPiece !== '' && !isNaN(Number(it.pricePerPiece)) && Number(it.pricePerPiece) > 0;
      const hasColor = (it.color || '').trim().length > 0;

      if (isTshirt(it)) {
        const hasPrintingType = (it.printingType || '').trim().length > 0;
        const needsSubOption = (it.printingType || '').trim() === 'Sublimation';
        const hasSubOption = !needsSubOption || (it.sublimationOption || '').trim().length > 0;
        const hasNeckType = (it.neckType || '').trim().length > 0;
        const hasSize = (it.size || '').trim().length > 0;

        if (!itemVal || !hasPrintingType || !hasSubOption || !hasNeckType || !hasFabric || !hasQty || !hasPrice || !hasSize || !hasColor) {
          const reqFields = needsSubOption
            ? 'Item, Printing Type, Option, Necktype, Fabric, Quantity, Price Per Piece, Size, and Color'
            : 'Item, Printing Type, Necktype, Fabric, Quantity, Price Per Piece, Size, and Color';
          alert(`Please fill in all mandatory fields for Item #${i + 1} (${reqFields}).`);
          return false;
        }
      } else {
        if (!itemVal || !hasFabric || !hasQty || !hasPrice || !hasColor) {
          alert(`Please fill in all mandatory fields for Item #${i + 1} (Item, Fabric, Quantity, Price Per Piece, and Color).`);
          return false;
        }
      }
    }
    return true;
  };

  const handleAddItem = () => {
    setItems([...items, { id: Date.now(), itemType: '', item: '', enterItem: '', neckType: '', pricePerPiece: '', fabric: '', quantity: '', size: '', color: '', printingType: '', sublimationOption: '' }]);
  };

  const handleItemChange = (id, fieldOrUpdates, value) => {
    setItems(items.map(item => {
      if ((item.id ?? item._id) === id) {
        if (typeof fieldOrUpdates === 'object') {
          return { ...item, ...fieldOrUpdates };
        }
        return { ...item, [fieldOrUpdates]: value };
      }
      return item;
    }));
  };

  const handleRemoveItem = (id) => {
    setItems(items.filter(item => (item.id ?? item._id) !== id));
  };

  const handleStartEditItems = () => {
    setItemsBackup(JSON.parse(JSON.stringify(items || [])));
    setIsEditingItems(true);
  };

  const handleCancelEditItems = () => {
    if (itemsBackup && Array.isArray(itemsBackup)) {
      setItems(itemsBackup);
    }
    if (orderApprovalData) {
      setFormData((prev) => ({
        ...prev,
        totalQuantity: orderApprovalData.totalQuantity || '',
        totalAmount: orderApprovalData.totalAmount || '',
        netAmount: orderApprovalData.netAmount || '',
        pendingAmount: orderApprovalData.pendingAmount || '',
      }));
    }
    setIsEditingItems(false);
  };

  const handleSaveItems = async () => {
    if (!editId || isSavingItems) return;

    if (!validateOrderItems(items)) {
      return;
    }

    setIsSavingItems(true);
    setActionSuccessMsg('');

    try {
      const actorName = currentUser?.name || 'Lead Manager';
      const actorRole = isLeadManager ? 'Lead Manager' : (currentUser?.role || 'Lead Manager');
      const actorId = currentUser?.id || 'lead_manager';

      const cleanItems = items.map((it) => {
        const itemObj = {
          item: it.item || (it.itemType === 't-shirt' ? 'T-Shirt' : it.enterItem || ''),
          itemType: it.itemType || '',
          enterItem: it.enterItem || '',
          printingType: it.printingType || '',
          sublimationOption: it.sublimationOption || '',
          collarType: it.collarType || '',
          neckType: it.neckType || '',
          pricePerPiece: it.pricePerPiece !== undefined && it.pricePerPiece !== '' ? Number(it.pricePerPiece) : 0,
          fabric: it.fabric || '',
          quantity: Number(it.quantity) || 0,
          size: it.size || '',
          color: it.color || '',
        };
        if (it._id && typeof it._id === 'string' && it._id.length === 24) {
          itemObj._id = it._id;
        }
        return itemObj;
      });

      const newTotalQuantity = cleanItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
      const newTotalAmount = Math.round(
        cleanItems.reduce((sum, it) => sum + ((Number(it.quantity) || 0) * (Number(it.pricePerPiece) || 0)), 0) * 100
      ) / 100;
      const gstPercent = parseFloat(formData.gst !== '' ? formData.gst : orderApprovalData?.gst) || 0;
      const newNetAmount = Math.round((newTotalAmount + (newTotalAmount * (gstPercent / 100))) * 100) / 100;
      const advance = parseFloat(formData.advanceAmount !== '' ? formData.advanceAmount : orderApprovalData?.advanceAmount) || 0;
      const newPendingAmount = Math.round((newNetAmount - advance) * 100) / 100;

      const payload = {
        items: cleanItems,
        totalQuantity: newTotalQuantity,
        totalAmount: newTotalAmount,
        netAmount: newNetAmount,
        pendingAmount: newPendingAmount,
        performedBy: actorName,
        performedByRole: actorRole,
        performedById: actorId,
        logAction: 'Order Items Edited by Lead Manager',
        logDetails: `Order items updated by ${actorName} (${actorRole}) during approval review.`,
      };

      const res = await api.put(`/api/leads/${editId}`, payload);
      if (res.data?.success) {
        setOrderApprovalData(res.data.data);
        syncUpdatedLeadInList(res.data.data);
        if (Array.isArray(res.data.data?.items)) {
          setItems(res.data.data.items);
        }
        setFormData((prev) => ({
          ...prev,
          totalQuantity: res.data.data?.totalQuantity ?? newTotalQuantity,
          totalAmount: res.data.data?.totalAmount ?? newTotalAmount,
          netAmount: res.data.data?.netAmount ?? newNetAmount,
          pendingAmount: res.data.data?.pendingAmount ?? newPendingAmount,
        }));
        setIsEditingItems(false);
        setActiveActivityTab('application');
        const successNotice = 'Items updated successfully! Changes saved and recorded in Activity Log.';
        setActionSuccessMsg(successNotice);
        setTimeout(() => setActionSuccessMsg(''), 5000);
      } else {
        alert(res.data?.message || 'Failed to update items.');
      }
    } catch (err) {
      console.error('Error saving items:', err);
      alert(err.response?.data?.message || 'Failed to save items. Please try again.');
    } finally {
      setIsSavingItems(false);
    }
  };

  const canSubmit = Boolean(query);

  const handleOpenWorkflowModal = (lead, e) => {
    if (e) e.stopPropagation();
    navigate(`/order/create-lead?id=${lead._id}&from=${encodeURIComponent(location.pathname)}&stage=${encodeURIComponent(lead.orderStage || 'sample')}`);
  };

  const handleCloseWorkflowModal = () => {
    // No-op for backwards compatibility
  };

  const handleExecuteStageTransition = async (action) => {
    if (submittingStageRef.current) return;
    const lead = orderApprovalData;
    if (!lead) return;
    const fromUrl = searchParams.get('from') || '';
    const currentOrderStage = (searchParams.get('stage') || lead.orderStage || 'sample').toLowerCase();
    let currentSub = (lead.subStage || 'order').toLowerCase().replace(/\s+/g, '-');
    if (fromUrl.includes('/pending-dispatch')) currentSub = 'pending-dispatch';
    else if (fromUrl.includes('/stock-dispatch')) currentSub = 'stock-dispatch';
    else if (fromUrl.includes('/vendor-received')) currentSub = 'vendor-received';
    else if (fromUrl.includes('/received-at-staging-room')) currentSub = 'received-at-staging-room';
    else if (fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) currentSub = 'received-at-staging-room';
    else if (fromUrl.includes('/ready-to-pick-production')) currentSub = 'ready-to-pick-production';
    else if (fromUrl.includes('/ready-to-pick-printing')) currentSub = 'ready-to-pick-printing';
    else if (fromUrl.includes('/customer-approval-awaiting')) currentSub = 'customer-approval-awaiting';
    else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) currentSub = 'staging-ground';
    else if (fromUrl.includes('/ready-to-pick-up')) currentSub = 'ready-to-pick-up';
    else if (fromUrl.includes('/ready-to-pick')) currentSub = 'ready-to-pick';
    else if (fromUrl.includes('/partial/payment-confirmation') || fromUrl.includes('/payment-confirmation')) currentSub = 'payment-confirmation';
    else if (fromUrl.includes('/partial/staging-room') || fromUrl.includes('/staging-room')) currentSub = currentOrderStage === 'sample' ? 'staging-ground' : 'staging-room';
    else if (fromUrl.includes('/quality-check')) currentSub = 'quality-check';
    else if (fromUrl.includes('/packaging')) currentSub = 'packaging';
    else if (fromUrl.includes('/delivery-pending')) currentSub = 'delivery-pending';
    else if (fromUrl.includes('/delivered')) currentSub = 'delivered';
    else if (fromUrl.includes('/customer-support')) currentSub = 'customer-support';
    else if (fromUrl.includes('/printing')) currentSub = 'printing';
    else if (fromUrl.includes('/stock')) currentSub = 'stock';
    else if (fromUrl.includes('/dtf-pending')) currentSub = 'dtf-pending';

    if (action === 'refer_back' && !stageForm.note.trim()) {
      alert('Please provide a mandatory note explaining the reason for referring back.');
      return;
    }

    submittingStageRef.current = true;
    setSubmittingStageAction(true);
    try {
      if (currentSub === 'ready-to-pick-production') {
        if (currentOrderStage === 'sample' || currentOrderStage === 'partial') {
          const stageDisplay = currentOrderStage === 'partial' ? 'Partial' : 'Sample';
          if (action === 'submit') {
            if (stageForm.logoReceived === 'no') {
              alert('Cannot deliver to printing: logo was marked as not received. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.logoReceived !== 'yes') {
              alert('Please select whether Logo Received? (Yes/No) before delivering to printing.');
              setSubmittingStageAction(false);
              return;
            }
          }

          const res = await api.patch(`/api/leads/${lead._id}/coordinator-handover`, {
            route: 'logo-cutting-to-printing',
            action,
            comment: stageForm.note.trim(),
            author: currentUser?.name || 'Alex Rivera (Coordinator)',
            handoverData: {
              logoReceived: stageForm.logoReceived,
              logoNotReceivedCount: stageForm.logoReceived === 'no' ? (Number(stageForm.logoNotReceivedCount) || 0) : 0,
              note: stageForm.note.trim(),
              ...buildStageAttachmentPatch(
                lead.productionHandoverData,
                getBatchKey(lead),
                'logoCuttingToPrinting',
                stageForm.coordLogoCuttingAttachments || []
              ),
            },
          });

          if (res.data?.success) {
            if (res.data?.data) {
              syncUpdatedLeadInList(res.data.data);
            }
            if (action === 'save') {
              if (res.data?.data) setOrderApprovalData(res.data.data);
              alert(`Stage details for Order #${lead.orderId || 'Order'} saved successfully!`);
              return;
            }
            if (action === 'submit') {
              alert(
                res.data.movedToPrinting
                  ? `Order #${lead.orderId || 'Order'} logos delivered to Printing! Both Stock & Production handovers complete — moved to ${stageDisplay} → Printing.`
                  : `Order #${lead.orderId || 'Order'} logos delivered to Printing! Waiting for Stock Staging handover before moving to ${stageDisplay} → Printing.`
              );
            } else {
              alert(`Order #${lead.orderId || 'Order'} referred back to Production → Staging Room.`);
            }
            const returnTarget = searchParams.get('returnTo') || searchParams.get('from') || `/order/${currentOrderStage}/ready-to-pick-production`;
            navigate(returnTarget);
          }
          return;
        }

        if (action === 'submit') {
          const payload = {
            productionHandoverComplete: true,
            productionHandoverAt: new Date(),
            productionHandoverBy: currentUser?.name || 'Alex Rivera (Coordinator)',
            performedBy: currentUser?.name || 'Alex Rivera',
            performedByRole: 'Coordinator',
            performedById: 'coordinator',
            logAction: 'Production Room - Logos Handed Over to Printing',
            logDetails: `Logos collected from Production Room and delivered to Printing Line by ${currentUser?.name || 'Alex Rivera'} (Coordinator).`,
          };
          await api.put(`/api/leads/${lead._id}`, payload);
          alert(`Order #${lead.orderId || 'Order'} logos picked up from Production Room and handed over to Printing Line!`);
          navigate('/');
          return;
        } else if (action === 'save') {
          alert('Stage details saved successfully.');
          return;
        } else if (action === 'refer_back') {
          await api.patch(`/api/leads/${lead._id}/production-task`, {
            action: 'refer_back',
            comment: stageForm.note || 'Coordinator referred back to Production Room',
            author: currentUser?.name || 'Alex Rivera',
          });
          alert(`Order #${lead.orderId || 'Order'} referred back to Production Room.`);
          navigate('/');
          return;
        }
      }

      if (currentSub === 'ready-to-pick-printing') {
        if (action === 'submit') {
          const payload = {
            printingHandoverComplete: true,
            printingHandoverAt: new Date(),
            printingHandoverBy: currentUser?.name || 'Alex Rivera (Coordinator)',
            performedBy: currentUser?.name || 'Alex Rivera',
            performedByRole: 'Coordinator',
            performedById: 'coordinator',
            logAction: 'Printing Line - Printed Garments Handed Over to Packaging',
            logDetails: `Printed garments collected from Printing Line and delivered to Packaging by ${currentUser?.name || 'Alex Rivera'} (Coordinator).`,
          };
          const res = await api.put(`/api/leads/${lead._id}`, payload);
          if (res.data?.data) {
            syncUpdatedLeadInList(res.data.data);
          }
          alert(`Order #${lead.orderId || 'Order'} printed garments picked up from Printing Line and handed over to Packaging!`);
          navigate('/');
          return;
        } else if (action === 'save') {
          alert('Stage details saved successfully.');
          return;
        } else if (action === 'refer_back') {
          await api.patch(`/api/leads/${lead._id}/printing-task`, {
            action: 'refer_back',
            comment: stageForm.note || 'Coordinator referred back to Printing Line',
            author: currentUser?.name || 'Alex Rivera',
          });
          alert(`Order #${lead.orderId || 'Order'} referred back to Printing Line.`);
          navigate('/');
          return;
        }
      }

      let toStage = currentOrderStage;
      let toSubStage = currentSub;
      let stageData = {};
      const isEmbLead = isOrderEmbroidery(lead) || fromUrl.includes('/embroidery');

      if (action === 'save') {
        toStage = currentOrderStage;
        toSubStage = currentSub;
        if (isEmbLead) {
          if (currentSub === 'pending-dispatch') {
            stageData = {
              hasPendingReason: stageForm.embroideryPendingReasonFlag || '',
              reasonDescription: stageForm.embroideryPendingReasonFlag === 'yes' ? (stageForm.embroideryPendingReasonDesc || '').trim() : '',
              attachments: Array.isArray(stageForm.embroideryPendingDispatchAttachments) ? stageForm.embroideryPendingDispatchAttachments : [],
              stageStatus: stageForm.embroideryPendingReasonFlag === 'yes' ? 'On Hold' : stageForm.embroideryPendingReasonFlag === 'no' ? 'Complete' : 'Work in Progress',
              note: stageForm.note,
            };
          } else if (currentSub === 'stock-dispatch') {
            stageData = {
              modeOfDelivery: stageForm.embroideryStockModeOfDelivery || '',
              quantityDispatched: stageForm.embroideryStockQuantityDispatched !== '' ? Number(stageForm.embroideryStockQuantityDispatched) : 0,
              dispatchDate: stageForm.embroideryStockDispatchDate || '',
              dispatched: stageForm.embroideryStockDispatched || 'yes',
              attachments: Array.isArray(stageForm.embroideryStockDispatchAttachments) ? stageForm.embroideryStockDispatchAttachments : [],
              stageStatus: stageForm.stageStatus || 'Work in Progress',
              note: stageForm.note,
            };
          } else if (currentSub === 'vendor-received') {
            stageData = {
              received: stageForm.embroideryVendorReceived || '',
              dispatchedQuantity: Number(lead.embroideryStockDispatchData?.quantityDispatched) || Number(lead.stockTaskData?.sampleDeduction) || Number(lead.totalQuantity) || 0,
              attachments: Array.isArray(stageForm.embroideryVendorReceivedAttachments) ? stageForm.embroideryVendorReceivedAttachments : [],
              stageStatus: stageForm.stageStatus || 'Work in Progress',
              note: stageForm.note,
            };
          } else if (currentSub === 'received-at-staging-room' || currentSub === 'vendor-dispatch-at-staging-room' || currentSub === 'vendor-dispatch') {
            const embDispatchedQtySave =
              Number(lead.embroideryStockDispatchData?.quantityDispatched) ||
              Number(lead.stockTaskData?.sampleDeduction) ||
              Number(lead.totalQuantity) ||
              0;
            const notRecSave =
              stageForm.embroideryVendorDispatchedToStaging === 'no'
                ? Number(stageForm.embroideryStagingQtyNotReceived) || 0
                : 0;
            const recSave =
              stageForm.embroideryVendorDispatchedToStaging === 'yes'
                ? embDispatchedQtySave
                : stageForm.embroideryVendorDispatchedToStaging === 'no'
                  ? Math.max(0, embDispatchedQtySave - notRecSave)
                  : 0;
            stageData = {
              qtyReceived: recSave,
              qtyNotReceived: notRecSave,
              dispatchedToStaging: stageForm.embroideryVendorDispatchedToStaging || '',
              attachments: Array.isArray(stageForm.embroideryVendorDispatchAttachments) ? stageForm.embroideryVendorDispatchAttachments : [],
              stageStatus: stageForm.stageStatus || 'Work in Progress',
              note: stageForm.note,
            };
          } else if (currentSub === 'delivery-pending') {
            stageData = buildDeliveryPendingStageData(stageForm);
          } else if (currentSub === 'delivered') {
            stageData = buildDeliveredStageData(stageForm);
          } else if (currentSub === 'customer-support') {
            stageData = {
              clientRating: Number(stageForm.completeClientRating) || 5,
              supportResolutionStatus: stageForm.completeSupportResolution || 'Delivered & Client Fully Satisfied',
              feedbackNotes: stageForm.completeClientFeedback || '',
              note: stageForm.note,
            };
          }
        } else if (currentOrderStage === 'sample') {
          if (currentSub === 'dtf-pending') {
            stageData = { dtfVerified: true, note: stageForm.note };
          } else if (currentSub === 'stock') {
            stageData = { stockVerified: true, note: stageForm.note };
          } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
            stageData = {
              stockSampleReceived: stageForm.stockSampleReceived,
              stockSampleNotReceivedCount: Number(stageForm.stockSampleNotReceivedCount) || 0,
              note: stageForm.note,
            };
          } else if (currentSub === 'printing') {
            stageData = {
              printingStatus: stageForm.stageStatus,
              stageStatus: stageForm.stageStatus,
              tshirtsOnHoldCount: stageForm.stageStatus === 'On Hold' ? Number(stageForm.tshirtsOnHoldCount) || 0 : 0,
              logosOnHoldCount: stageForm.stageStatus === 'On Hold' ? Number(stageForm.logosOnHoldCount) || 0 : 0,
              stockSampleReceived: stageForm.stockSampleReceived,
              stockSampleNotReceivedCount: Number(stageForm.stockSampleNotReceivedCount) || 0,
              prodSampleReceived: stageForm.prodSampleReceived,
              prodSampleNotReceivedCount: Number(stageForm.prodSampleNotReceivedCount) || 0,
              itemPrinted: stageForm.itemPrinted,
              printedCount: Number(stageForm.printedCount) || 1,
              receivedCount: Number(stageForm.printedCount) || Number(stageForm.receivedCount) || 1,
              readyToPickupCount: Number(stageForm.readyToPickupCount) || 1,
              note: stageForm.note,
            };
          } else if (currentSub === 'ready-to-pick-up') {
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else if (currentSub === 'staging-ground' || currentSub === 'staging-room') {
            stageData = {
              readyToPickSampleReceived: stageForm.readyToPickSampleReceived,
              readyToPickSampleNotReceivedCount: stageForm.readyToPickSampleReceived === 'no' ? Number(stageForm.readyToPickSampleNotReceivedCount) || 0 : 0,
              rackNo: String(stageForm.rackNo || '').trim(),
              stagedRackNumber: String(stageForm.rackNo || '').trim(),
              stagingStatus: stageForm.stageStatus || 'Complete',
              orderRequirementMatch: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'customer-approval-awaiting') {
            stageData = {
              customerApproved: stageForm.customerApproved,
              paymentStatus: stageForm.paymentStatus,
              partialQuantity: Number(stageForm.partialQuantity) || 0,
              paymentMode: stageForm.paymentMode || 'Bank Transfer',
              paymentReferenceId: stageForm.paymentReferenceId || '',
              amountReceived: Number(stageForm.amountReceived) || 0,
              balanceRemaining: Number(stageForm.balanceRemaining) || 0,
              stageStatus: stageForm.stageStatus || (stageForm.customerApproved === 'yes' ? 'Complete' : 'Work in Progress'),
              note: stageForm.note,
            };
          }
        } else if (currentOrderStage === 'partial') {
          if (currentSub === 'dtf-pending') {
            stageData = { dtfVerified: true, note: stageForm.note };
          } else if (currentSub === 'stock') {
            stageData = { stockVerified: true, note: stageForm.note };
          } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
            stageData = {
              stockSampleReceived: stageForm.stockSampleReceived,
              stockSampleNotReceivedCount: Number(stageForm.stockSampleNotReceivedCount) || 0,
              note: stageForm.note,
            };
          } else if (currentSub === 'printing') {
            stageData = {
              printingStatus: stageForm.partialPrintingStatus,
              printedCount: Number(stageForm.partialPrintedCount) || 80,
              note: stageForm.note,
            };
          } else if (currentSub === 'quality-check') {
            stageData = {
              passedCount: Number(stageForm.partialQcPassedCount) || 80,
              rejectedCount: Number(stageForm.partialQcRejectedCount) || 0,
              qcPassed: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'packaging') {
            stageData = {
              packedCount: Number(stageForm.partialPackedCount) || 80,
              cartonCount: Number(stageForm.partialCartonCount) || 2,
              packagingComplete: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'ready-to-pick-up') {
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else if (currentSub === 'staging-room') {
            stageData = {
              stagedRackNumber: stageForm.partialStagingRack || '',
              dispatchReady: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'payment-confirmation') {
            stageData = {
              invoiceNumber: stageForm.partialInvoiceNo || '',
              paymentMode: stageForm.partialPaymentMode || 'Bank Transfer',
              amountReceived: Number(stageForm.partialAmountReceived) || 0,
              partialAmountReceived: Number(stageForm.partialAmountReceived) || 0,
              remainingAmountReceived: Number(stageForm.partialAmountReceived) || 0,
              balancePending: Number(stageForm.partialBalanceRemaining) || 0,
              partialPaidFully: stageForm.partialPaidFully || 'yes',
              paymentVerified: stageForm.partialPaidFully === 'yes',
              note: stageForm.note,
            };
          }
        } else if (currentOrderStage === 'complete') {
          if (currentSub === 'dtf-pending') {
            stageData = { dtfVerified: true, note: stageForm.note };
          } else if (currentSub === 'stock') {
            stageData = { stockVerified: true, note: stageForm.note };
          } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
            stageData = {
              stockSampleReceived: stageForm.stockSampleReceived,
              stockSampleNotReceivedCount: Number(stageForm.stockSampleNotReceivedCount) || 0,
              note: stageForm.note,
            };
          } else if (currentSub === 'printing') {
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              printingStatus: stageForm.completePrintingStatus,
              printedCount: Number(stageForm.completePrintedCount) || completeAllocQty,
              note: stageForm.note,
            };
          } else if (currentSub === 'quality-check') {
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              passedCount: Number(stageForm.completeQcPassedCount) || completeAllocQty,
              rejectedCount: Number(stageForm.completeQcRejectedCount) || 0,
              qcPassed: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'packaging') {
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              masterCartonsCount: Number(stageForm.completeMasterCartonsCount) || 4,
              totalUnitsPacked: Number(stageForm.completeUnitsPacked) || completeAllocQty,
              packagingComplete: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'ready-to-pick-up') {
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else if (currentSub === 'staging-room' || currentSub === 'staging-ground') {
            stageData = {
              bayStaged: stageForm.completeStagingBayStaged !== false,
              cartonCountMatched: stageForm.completeStagingCartonCountMatched !== false,
              stagedRackNumber: stageForm.completeStagingRack || '',
              dispatchReady: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'delivery-pending') {
            stageData = buildDeliveryPendingStageData(stageForm);
          } else if (currentSub === 'delivered') {
            stageData = {
              deliveredDate: stageForm.completeDeliveryDate || new Date().toISOString().split('T')[0],
              receivedBy: stageForm.completeReceivedBy || lead.clientName || 'Store Manager',
              recipientContact: stageForm.completeRecipientPhone || lead.phoneNumber || '+91 98110 00000',
              podNumber: stageForm.completePodNumber || 'POD-99214',
              deliveryVerified: true,
              note: stageForm.note,
            };
          } else if (currentSub === 'customer-support') {
            stageData = {
              clientRating: Number(stageForm.completeClientRating) || 5,
              supportResolutionStatus: stageForm.completeSupportResolution || 'Delivered & Client Fully Satisfied',
              feedbackNotes: stageForm.completeClientFeedback || '',
              note: stageForm.note,
            };
          }
        }
      } else if (isEmbLead) {
        toStage = currentOrderStage || 'sample';
        const embDispatchedQty =
          Number(lead.embroideryStockDispatchData?.quantityDispatched) ||
          Number(lead.stockTaskData?.sampleDeduction) ||
          Number(lead.totalQuantity) ||
          0;
        const maxEmbOrderQty =
          Number(lead.totalQuantity) ||
          (Array.isArray(lead.items) ? lead.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0) ||
          0;

        if (currentSub === 'pending-dispatch') {
          if (action === 'submit') {
            if (stageForm.embroideryPendingReasonFlag === 'yes') {
              alert('Cannot submit order: Reason for Pending is Yes. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.embroideryPendingReasonFlag !== 'no') {
              alert('Please select Yes or No for Reason for Pending before submitting.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'stock-dispatch';
            stageData = {
              hasPendingReason: 'no',
              reasonDescription: '',
              clearedAt: new Date(),
              attachments: Array.isArray(stageForm.embroideryPendingDispatchAttachments) ? stageForm.embroideryPendingDispatchAttachments : [],
              stageStatus: 'Complete',
              note: stageForm.note,
            };
          } else {
            toSubStage = 'order';
            stageData = {
              hasPendingReason: stageForm.embroideryPendingReasonFlag || '',
              reasonDescription: (stageForm.embroideryPendingReasonDesc || '').trim(),
              attachments: Array.isArray(stageForm.embroideryPendingDispatchAttachments) ? stageForm.embroideryPendingDispatchAttachments : [],
              stageStatus: 'Referred Back',
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'stock-dispatch') {
          if (action === 'submit') {
            const qtyDisp = Number(stageForm.embroideryStockQuantityDispatched);
            if (!stageForm.embroideryStockModeOfDelivery) {
              alert('Please select Mode of Delivery before submitting Stock Dispatch.');
              setSubmittingStageAction(false);
              return;
            }
            if (!qtyDisp || isNaN(qtyDisp) || qtyDisp <= 0) {
              alert('Please enter a valid Quantity Dispatched greater than 0.');
              setSubmittingStageAction(false);
              return;
            }
            if (maxEmbOrderQty > 0 && qtyDisp > maxEmbOrderQty) {
              alert(`Quantity Dispatched (${qtyDisp} pcs) cannot exceed total order quantity (${maxEmbOrderQty} pcs).`);
              setSubmittingStageAction(false);
              return;
            }
            if (!stageForm.embroideryStockDispatchDate) {
              alert('Please select Date of Dispatch before submitting Stock Dispatch.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'vendor-received';
            stageData = {
              modeOfDelivery: stageForm.embroideryStockModeOfDelivery,
              quantityDispatched: qtyDisp,
              dispatchDate: stageForm.embroideryStockDispatchDate,
              dispatched: 'yes',
              dispatchComplete: true,
              dispatchedAt: new Date(),
              attachments: Array.isArray(stageForm.embroideryStockDispatchAttachments) ? stageForm.embroideryStockDispatchAttachments : [],
              stageStatus: 'Complete',
              note: stageForm.note,
            };
          } else {
            toSubStage = 'pending-dispatch';
            stageData = {
              modeOfDelivery: stageForm.embroideryStockModeOfDelivery || '',
              quantityDispatched: stageForm.embroideryStockQuantityDispatched !== '' ? Number(stageForm.embroideryStockQuantityDispatched) : 0,
              dispatchDate: stageForm.embroideryStockDispatchDate || '',
              dispatched: stageForm.embroideryStockDispatched || '',
              attachments: Array.isArray(stageForm.embroideryStockDispatchAttachments) ? stageForm.embroideryStockDispatchAttachments : [],
              stageStatus: 'Referred Back',
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'vendor-received') {
          if (action === 'submit') {
            if (stageForm.embroideryVendorReceived !== 'yes' && stageForm.embroideryVendorReceived !== 'no') {
              alert(`Please select Yes or No for "${embDispatchedQty} numbers of quantity received?" before submitting.`);
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.embroideryVendorReceived === 'no' && !stageForm.note.trim()) {
              alert('Please enter a mandatory remark explaining why the dispatched quantity was not received.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'received-at-staging-room';
            stageData = {
              received: stageForm.embroideryVendorReceived,
              dispatchedQuantity: embDispatchedQty,
              receivedComplete: true,
              receivedAt: new Date(),
              attachments: Array.isArray(stageForm.embroideryVendorReceivedAttachments) ? stageForm.embroideryVendorReceivedAttachments : [],
              stageStatus: stageForm.embroideryVendorReceived === 'no' ? 'On Hold' : 'Complete',
              note: stageForm.note,
            };
          } else {
            toSubStage = 'stock-dispatch';
            stageData = {
              received: stageForm.embroideryVendorReceived || '',
              dispatchedQuantity: embDispatchedQty,
              attachments: Array.isArray(stageForm.embroideryVendorReceivedAttachments) ? stageForm.embroideryVendorReceivedAttachments : [],
              stageStatus: 'Referred Back',
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'received-at-staging-room' || currentSub === 'vendor-dispatch-at-staging-room' || currentSub === 'vendor-dispatch') {
          if (action === 'submit') {
            if (stageForm.embroideryVendorDispatchedToStaging !== 'yes' && stageForm.embroideryVendorDispatchedToStaging !== 'no') {
              alert(`Please select Yes or No for Number of Quantity Received (${embDispatchedQty}) before submitting.`);
              setSubmittingStageAction(false);
              return;
            }
            const qtyNotRec =
              stageForm.embroideryVendorDispatchedToStaging === 'no'
                ? Number(stageForm.embroideryStagingQtyNotReceived)
                : 0;
            if (
              stageForm.embroideryVendorDispatchedToStaging === 'no' &&
              (stageForm.embroideryStagingQtyNotReceived === '' || isNaN(qtyNotRec) || qtyNotRec < 0)
            ) {
              alert('Please enter a valid Quantity Not Received (0 or greater).');
              setSubmittingStageAction(false);
              return;
            }
            const qtyRec = Math.max(0, embDispatchedQty - qtyNotRec);
            toSubStage = 'delivery-pending';
            stageData = {
              qtyReceived: qtyRec,
              qtyNotReceived: qtyNotRec,
              dispatchedToStaging: stageForm.embroideryVendorDispatchedToStaging,
              stagingReady: true,
              receivedAtStagingAt: new Date(),
              attachments: Array.isArray(stageForm.embroideryVendorDispatchAttachments) ? stageForm.embroideryVendorDispatchAttachments : [],
              stageStatus: stageForm.embroideryVendorDispatchedToStaging === 'no' ? 'On Hold' : 'Complete',
              note: stageForm.note,
            };
          } else {
            toSubStage = 'vendor-received';
            stageData = {
              qtyReceived: Number(stageForm.embroideryStagingQtyReceived) || 0,
              qtyNotReceived: Number(stageForm.embroideryStagingQtyNotReceived) || 0,
              dispatchedToStaging: stageForm.embroideryVendorDispatchedToStaging || '',
              attachments: Array.isArray(stageForm.embroideryVendorDispatchAttachments) ? stageForm.embroideryVendorDispatchAttachments : [],
              stageStatus: 'Referred Back',
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'delivery-pending') {
          if (action === 'submit') {
            toSubStage = 'delivered';
            stageData = buildDeliveryPendingStageData(stageForm);
          } else {
            toSubStage = 'received-at-staging-room';
          }
        } else if (currentSub === 'delivered') {
          if (action === 'submit') {
            toSubStage = 'customer-support';
            stageData = buildDeliveredStageData(stageForm);
          } else {
            toSubStage = 'delivery-pending';
          }
        } else if (currentSub === 'customer-support') {
          if (action === 'submit') {
            toSubStage = 'customer-support';
            stageData = {
              clientRating: Number(stageForm.completeClientRating) || 5,
              supportResolutionStatus: stageForm.completeSupportResolution || 'Delivered & Client Fully Satisfied',
              feedbackNotes: stageForm.completeClientFeedback || 'Excellent quality and timely delivery',
              orderFulfilled: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'delivered';
          }
        }
      } else if (currentOrderStage === 'sample') {
        if (currentSub === 'dtf-pending') {
          if (action === 'submit') {
            toSubStage = 'stock';
            stageData = { dtfVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'stock') {
          if (action === 'submit') {
            toSubStage = 'ready-to-pick';
            stageData = { stockVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'dtf-pending';
          }
        } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
          if (action === 'submit') {
            if (stageForm.stockSampleReceived === 'no') {
              alert('Cannot deliver to printing: stock sample was marked as not received. Order is On Hold.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.stockSampleReceived !== 'yes') {
              alert('Please select whether stock sample was received before delivering to printing.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'printing';
            stageData = {
              stockSampleReceived: 'yes',
              stockHandoverComplete: true,
              stockHandoverAt: new Date(),
              stockHandoverBy: currentUser?.name || 'Alex Rivera (Coordinator)',
              performedBy: currentUser?.name || 'Alex Rivera',
              performedByRole: 'Coordinator',
              performedById: 'coordinator',
              logAction: 'Delivered From Stock to Printing by Coordinator',
              logDetails: `Stock garments collected from Stock Room and delivered to Printing Floor by ${currentUser?.name || 'Alex Rivera'} (Coordinator). Advanced to Sample → Printing.`,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'stock';
          }
        } else if (currentSub === 'printing') {
          if (action === 'submit') {
            if (stageForm.stockSampleReceived === 'no' || stageForm.prodSampleReceived === 'no') {
              alert('Cannot submit order: sample/logo was not received from stock room or production team. Order is On Hold.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.stockSampleReceived !== 'yes' || stageForm.prodSampleReceived !== 'yes') {
              alert('Please select whether samples were received from stock room and production team.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.stageStatus !== 'Complete') {
              alert('Stage status must be Complete to advance to Ready to Pick Up.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'ready-to-pick-up';
            stageData = {
              printingStatus: stageForm.stageStatus,
              stageStatus: stageForm.stageStatus,
              tshirtsOnHoldCount: stageForm.stageStatus === 'On Hold' ? Number(stageForm.tshirtsOnHoldCount) || 0 : 0,
              logosOnHoldCount: stageForm.stageStatus === 'On Hold' ? Number(stageForm.logosOnHoldCount) || 0 : 0,
              stockSampleReceived: stageForm.stockSampleReceived,
              stockSampleNotReceivedCount: stageForm.stockSampleReceived === 'no' ? Number(stageForm.stockSampleNotReceivedCount) || 0 : 0,
              prodSampleReceived: stageForm.prodSampleReceived,
              prodSampleNotReceivedCount: stageForm.prodSampleReceived === 'no' ? Number(stageForm.prodSampleNotReceivedCount) || 0 : 0,
              itemPrinted: stageForm.itemPrinted,
              printedCount: Number(stageForm.printedCount) || 1,
              receivedCount: Number(stageForm.printedCount) || Number(stageForm.receivedCount) || 1,
              readyToPickupCount: Number(stageForm.readyToPickupCount) || 1,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'ready-to-pick-up') {
          if (action === 'submit') {
            if (stageForm.printingSampleReceived === 'no') {
              alert('Cannot submit order: sample was not received from printing. Order is On Hold. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.printingSampleReceived !== 'yes') {
              alert('Please select whether sample was received from printing.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no') {
              alert('Cannot submit order: garments/items do not match client order specifications. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'staging-room';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else {
            toSubStage = 'printing';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: 'Referred Back',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'staging-ground' || currentSub === 'staging-room') {
          if (action === 'submit') {
            if (stageForm.readyToPickSampleReceived === 'no') {
              alert('Cannot submit order: items were not received from ready to pick stage. Order is On Hold.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.readyToPickSampleReceived !== 'yes') {
              alert('Please select whether items were received from ready to pick stage.');
              setSubmittingStageAction(false);
              return;
            }
            if (!stageForm.rackNo || !String(stageForm.rackNo).trim()) {
              alert('Please enter the rack number where the sample is staged.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'customer-approval-awaiting';
            stageData = {
              readyToPickSampleReceived: stageForm.readyToPickSampleReceived,
              readyToPickSampleNotReceivedCount: 0,
              rackNo: String(stageForm.rackNo).trim(),
              stagedRackNumber: String(stageForm.rackNo).trim(),
              stagingStatus: stageForm.stageStatus || 'Complete',
              orderRequirementMatch: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'ready-to-pick-up';
          }
        } else if (currentSub === 'customer-approval-awaiting') {
          if (action === 'submit') {
            if (stageForm.customerApproved === 'no') {
              // Customer not approved -> go back to sample -> order
              toStage = 'sample';
              toSubStage = 'order';
              stageData = {
                customerApproved: 'no',
                stageStatus: 'Revisions Needed',
                note: stageForm.note,
              };
            } else if (stageForm.customerApproved === 'yes') {
              if (!stageForm.paymentStatus) {
                alert('Please select payment status.');
                setSubmittingStageAction(false);
                return;
              }
              if (stageForm.paymentStatus === 'not_received') {
                alert('Payment is marked as Not Received. Order remains on hold in Customer Approval Awaiting until payment is received.');
                setSubmittingStageAction(false);
                return;
              }
              if (stageForm.paymentStatus === 'fully_received') {
                toStage = 'complete';
                toSubStage = 'order';
                stageData = {
                  customerApproved: 'yes',
                  paymentStatus: 'fully_received',
                  amountReceived: Number(stageForm.amountReceived) || Number(lead.netAmount || lead.totalAmount) || 0,
                  balanceRemaining: 0,
                  paymentMode: stageForm.paymentMode || 'Bank Transfer',
                  paymentReferenceId: stageForm.paymentReferenceId || '',
                  stageStatus: 'Complete',
                  note: stageForm.note,
                };
              } else if (stageForm.paymentStatus === 'partial_received') {
                const totalQty = lead.totalQuantity || 100;
                const partialQty = Number(stageForm.partialQuantity);
                if (!partialQty || partialQty <= 0) {
                  alert('Please enter a valid partial quantity (pieces) to produce for this partial run.');
                  setSubmittingStageAction(false);
                  return;
                }
                if (partialQty > totalQty) {
                  alert(`Partial quantity (${partialQty} pcs) cannot exceed the total order quantity of ${totalQty} pcs.`);
                  setSubmittingStageAction(false);
                  return;
                }
                toStage = 'partial';
                toSubStage = 'order';
                stageData = {
                  customerApproved: 'yes',
                  paymentStatus: 'partial_received',
                  partialQuantity: partialQty,
                  amountReceived: Number(stageForm.amountReceived) || 0,
                  balanceRemaining: Number(stageForm.balanceRemaining) || 0,
                  paymentMode: stageForm.paymentMode || 'Bank Transfer',
                  paymentReferenceId: stageForm.paymentReferenceId || '',
                  stageStatus: 'Complete',
                  note: stageForm.note,
                };
              }
            } else {
              alert('Please select whether customer approved sample.');
              setSubmittingStageAction(false);
              return;
            }
          } else {
            // Refer back action -> go back to sample -> order
            toStage = 'sample';
            toSubStage = 'order';
            stageData = {
              customerApproved: 'no',
              note: stageForm.note,
            };
          }
        }
      } else if (currentOrderStage === 'partial') {
        if (currentSub === 'dtf-pending') {
          if (action === 'submit') {
            toSubStage = 'stock';
            stageData = { dtfVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'stock') {
          if (action === 'submit') {
            toSubStage = 'ready-to-pick';
            stageData = { stockVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'dtf-pending';
          }
        } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
          if (action === 'submit') {
            if (stageForm.stockSampleReceived === 'no') {
              alert('Cannot deliver to printing: stock sample was marked as not received. Order is On Hold.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.stockSampleReceived !== 'yes') {
              alert('Please select whether stock sample was received before delivering to printing.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'printing';
            stageData = {
              stockSampleReceived: 'yes',
              stockHandoverComplete: true,
              stockHandoverAt: new Date(),
              stockHandoverBy: currentUser?.name || 'Alex Rivera (Coordinator)',
              performedBy: currentUser?.name || 'Alex Rivera',
              performedByRole: 'Coordinator',
              performedById: 'coordinator',
              logAction: 'Delivered From Stock to Printing by Coordinator',
              logDetails: `Stock garments collected from Stock Room and delivered to Printing Floor by ${currentUser?.name || 'Alex Rivera'} (Coordinator). Advanced to Sample → Printing.`,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'stock';
          }
        } else if (currentSub === 'printing') {
          if (action === 'submit') {
            if (stageForm.partialPrintingStatus === 'Complete') {
              toSubStage = 'quality-check';
            } else {
              toSubStage = 'printing';
            }
            stageData = {
              printingStatus: stageForm.partialPrintingStatus,
              printedCount: Number(stageForm.partialPrintedCount) || 80,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'quality-check') {
          if (action === 'submit') {
            toSubStage = 'packaging';
            stageData = {
              passedCount: Number(stageForm.partialQcPassedCount) || 80,
              rejectedCount: Number(stageForm.partialQcRejectedCount) || 0,
              qcPassed: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'printing';
          }
        } else if (currentSub === 'packaging') {
          if (action === 'submit') {
            toSubStage = 'ready-to-pick-up';
            stageData = {
              packedCount: Number(stageForm.partialPackedCount) || 80,
              cartonCount: Number(stageForm.partialCartonCount) || 2,
              packagingComplete: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'quality-check';
          }
        } else if (currentSub === 'ready-to-pick-up') {
          if (action === 'submit') {
            if (stageForm.printingSampleReceived === 'no') {
              alert('Cannot submit order: packaged batch was not received. Order is On Hold. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.printingSampleReceived !== 'yes') {
              alert('Please select whether batch was received from packaging.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no') {
              alert('Cannot submit order: garments/items do not match client order specifications. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'staging-room';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: 0,
              sampleRequirementMatch: true,
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else {
            toSubStage = 'packaging';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: 'Referred Back',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'staging-room') {
          if (action === 'submit') {
            toSubStage = 'payment-confirmation';
            stageData = {
              stagedRackNumber: stageForm.partialStagingRack || '',
              dispatchReady: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'ready-to-pick-up';
          }
        } else if (currentSub === 'payment-confirmation') {
          if (action === 'submit') {
            toStage = 'complete';
            toSubStage = 'order';
            stageData = {
              invoiceNumber: stageForm.partialInvoiceNo || '',
              paymentMode: stageForm.partialPaymentMode || 'Bank Transfer',
              amountReceived: Number(stageForm.partialAmountReceived) || 0,
              partialAmountReceived: Number(stageForm.partialAmountReceived) || 0,
              remainingAmountReceived: Number(stageForm.partialAmountReceived) || 0,
              balancePending: Number(stageForm.partialBalanceRemaining) || 0,
              partialPaidFully: stageForm.partialPaidFully || 'yes',
              paymentVerified: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'staging-room';
          }
        }
      } else if (currentOrderStage === 'complete') {
        if (currentSub === 'dtf-pending') {
          if (action === 'submit') {
            toSubStage = 'stock';
            stageData = { dtfVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'stock') {
          if (action === 'submit') {
            toSubStage = 'ready-to-pick';
            stageData = { stockVerified: true, note: stageForm.note };
          } else {
            toSubStage = 'dtf-pending';
          }
        } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
          if (action === 'submit') {
            if (stageForm.stockSampleReceived === 'no') {
              alert('Cannot deliver to printing: stock sample was marked as not received. Order is On Hold.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.stockSampleReceived !== 'yes') {
              alert('Please select whether stock sample was received before delivering to printing.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'printing';
            stageData = {
              stockSampleReceived: 'yes',
              stockHandoverComplete: true,
              stockHandoverAt: new Date(),
              stockHandoverBy: currentUser?.name || 'Alex Rivera (Coordinator)',
              performedBy: currentUser?.name || 'Alex Rivera',
              performedByRole: 'Coordinator',
              performedById: 'coordinator',
              logAction: 'Delivered From Stock to Printing by Coordinator',
              logDetails: `Stock garments collected from Stock Room and delivered to Printing Floor by ${currentUser?.name || 'Alex Rivera'} (Coordinator). Advanced to Sample → Printing.`,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'stock';
          }
        } else if (currentSub === 'printing') {
          if (action === 'submit') {
            if (stageForm.completePrintingStatus === 'Complete') {
              toSubStage = 'quality-check';
            } else {
              toSubStage = 'printing';
            }
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              printingStatus: stageForm.completePrintingStatus,
              printedCount: Number(stageForm.completePrintedCount) || completeAllocQty,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'order';
          }
        } else if (currentSub === 'quality-check') {
          if (action === 'submit') {
            toSubStage = 'packaging';
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              passedCount: Number(stageForm.completeQcPassedCount) || completeAllocQty,
              rejectedCount: Number(stageForm.completeQcRejectedCount) || 0,
              qcPassed: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'printing';
          }
        } else if (currentSub === 'packaging') {
          if (action === 'submit') {
            toSubStage = 'ready-to-pick-up';
            const completeAllocQty = Math.max(0, (Number(lead.totalQuantity) || 100) - (Number(lead.customerApprovalData?.partialQuantity) || (lead.partialPrintingData ? 50 : 0))) || lead.totalQuantity || 100;
            stageData = {
              masterCartonsCount: Number(stageForm.completeMasterCartonsCount) || 4,
              totalUnitsPacked: Number(stageForm.completeUnitsPacked) || completeAllocQty,
              packagingComplete: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'quality-check';
          }
        } else if (currentSub === 'ready-to-pick-up') {
          if (action === 'submit') {
            if (stageForm.printingSampleReceived === 'no') {
              alert('Cannot submit order: packaged batch was not received. Order is On Hold. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.printingSampleReceived !== 'yes') {
              alert('Please select whether batch was received from packaging.');
              setSubmittingStageAction(false);
              return;
            }
            if (stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no') {
              alert('Cannot submit order: garments/items do not match client order specifications. Only Save and Refer Back are available.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'staging-room';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: 0,
              sampleRequirementMatch: true,
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: stageForm.stageStatus || 'Complete',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          } else {
            toSubStage = 'packaging';
            const finalStagingPcs = Number(stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount) || 1;
            stageData = {
              printingSampleReceived: stageForm.printingSampleReceived,
              printingSampleNotReceivedCount: stageForm.printingSampleReceived === 'no' ? Number(stageForm.printingSampleNotReceivedCount) || 0 : 0,
              sampleRequirementMatch: stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no',
              readyToPickupCount: finalStagingPcs,
              verifiedPickupCount: finalStagingPcs,
              stagingCount: finalStagingPcs,
              pickupStatus: 'Referred Back',
              attachments: Array.isArray(stageForm.readyToPickUpAttachments) ? stageForm.readyToPickUpAttachments : [],
              note: stageForm.note,
            };
          }
        } else if (currentSub === 'staging-room' || currentSub === 'staging-ground') {
          if (action === 'submit') {
            if (stageForm.completeStagingBayStaged === false || stageForm.completeStagingCartonCountMatched === false) {
              alert('Cannot submit order: please verify all staging room checks before moving to Ready to Deliver.');
              setSubmittingStageAction(false);
              return;
            }
            if (!stageForm.completeStagingRack || !String(stageForm.completeStagingRack).trim()) {
              alert('Please enter the staging rack / bay identifier.');
              setSubmittingStageAction(false);
              return;
            }
            toSubStage = 'delivery-pending';
            stageData = {
              bayStaged: stageForm.completeStagingBayStaged !== false,
              cartonCountMatched: stageForm.completeStagingCartonCountMatched !== false,
              stagedRackNumber: String(stageForm.completeStagingRack).trim(),
              dispatchReady: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'ready-to-pick-up';
          }
        } else if (currentSub === 'delivery-pending') {
          if (action === 'submit') {
            toSubStage = 'delivered';
            stageData = buildDeliveryPendingStageData(stageForm);
          } else {
            toSubStage = 'staging-room';
          }
        } else if (currentSub === 'delivered') {
          if (action === 'submit') {
            toSubStage = 'customer-support';
            stageData = buildDeliveredStageData(stageForm);
          } else {
            toSubStage = 'delivery-pending';
          }
        } else if (currentSub === 'customer-support') {
          if (action === 'submit') {
            toStage = 'complete';
            toSubStage = 'customer-support';
            stageData = {
              clientRating: Number(stageForm.completeClientRating) || 5,
              supportResolutionStatus: stageForm.completeSupportResolution || 'Delivered & Client Fully Satisfied',
              feedbackNotes: stageForm.completeClientFeedback || 'Excellent quality and timely delivery',
              orderFulfilled: true,
              note: stageForm.note,
            };
          } else {
            toSubStage = 'delivered';
          }
        }
      }

      const payload = {
        fromStage: currentOrderStage,
        toStage,
        fromSubStage: currentSub,
        toSubStage,
        action,
        stageData: {
          ...stageData,
          ...(stageForm.assignedTo !== undefined ? { assignedTo: stageForm.assignedTo } : {}),
        },
        assignedTo: stageForm.assignedTo || '',
        comment: stageForm.note.trim(),
        author: currentUser?.name || 'Operator',
        role: currentUser?.role || 'Manager',
      };

      const res = await api.patch(`/api/leads/${lead._id}/stage-transition`, payload);
      if (res.data?.success) {
        if (res.data?.data) {
          syncUpdatedLeadInList(res.data.data);
        }
        if (action === 'save') {
          if (res.data?.data) {
            setOrderApprovalData(res.data.data);
          }
          alert(`Stage details for Order #${lead.orderId || 'Order'} saved successfully!`);
          return;
        }
        let msg = `Order #${lead.orderId || 'Order'} `;
        if (action === 'refer_back') {
          msg += isEmbLead && currentSub === 'stock-dispatch'
            ? `referred back to Stock Room Verification.`
            : `referred back to ${toSubStage.replace(/-/g, ' ')}.`;
        } else if (currentSub === 'ready-to-pick' || currentSub === 'ready-to-pickup') {
          msg += `delivered from stock to printing! Advanced to ${toStage.toUpperCase()} -> PRINTING.`;
        } else if (currentSub === 'customer-approval-awaiting' && currentOrderStage === 'sample') {
          if (stageForm.customerApproved === 'no' || action === 'refer_back') {
            msg += `sample not approved. Order returned to Sample -> Order.`;
          } else {
            msg += `sample approved! Order advanced to Partial Stage (Stock & Production tasks assigned).`;
          }
        } else if (currentSub === 'payment-confirmation' && currentOrderStage === 'partial') {
          msg += `partial payment verified! Order advanced to Complete Stage (Stock Room task assigned — Production Room skipped).`;
        } else if (currentSub === 'customer-support' && (currentOrderStage === 'complete' || isEmbLead)) {
          msg += isEmbLead
            ? `order successfully completed!`
            : `order successfully completed and moved to Completed Orders!`;
        } else {
          msg += `advanced to ${(isEmbLead ? 'EMBROIDERY' : toStage.toUpperCase())} -> ${toSubStage.replace(/-/g, ' ').toUpperCase()}!`;
        }
        alert(msg);
        if (isCoordinator && (currentOrderStage === 'sample' || currentOrderStage === 'partial' || currentOrderStage === 'complete') && currentSub === 'ready-to-pick-up') {
          const returnTarget = searchParams.get('returnTo') || searchParams.get('from') || `/order/${currentOrderStage}/ready-to-pick-up`;
          navigate(returnTarget);
        } else if (isEmbLead) {
          navigate(`/order/embroidery/sample/${toSubStage}`);
        } else if (currentSub === 'customer-support' && currentOrderStage === 'complete' && action === 'submit' && !isOrderEmbroidery(lead)) {
          navigate('/order/completed-orders');
        } else if (toSubStage === 'customer-support') {
          navigate('/order/customer-support');
        } else {
          navigate(`/order/${toStage}/${toSubStage}`);
        }
      }
    } catch (err) {
      console.error('Error transitioning stage:', err);
      alert('Failed to update stage: ' + (err.response?.data?.message || err.message));
    } finally {
      submittingStageRef.current = false;
      setSubmittingStageAction(false);
    }
  };

  const handleStockSampleReceivedChange = (val) => {
    const prodVal = stageForm.prodSampleReceived;
    let nextStatus = stageForm.stageStatus;
    if (val === 'no' || prodVal === 'no') {
      nextStatus = 'On Hold';
    } else if (val === 'yes' && prodVal === 'yes') {
      nextStatus = 'Complete';
    } else if (val === 'yes' && !prodVal) {
      nextStatus = 'Work in Progress';
    } else if (!val) {
      nextStatus = prodVal === 'no' ? 'On Hold' : 'Work in Progress';
    }
    setStageForm((prev) => ({
      ...prev,
      stockSampleReceived: val,
      stageStatus: nextStatus,
    }));
  };

  const handleProdSampleReceivedChange = (val) => {
    const stockVal = stageForm.stockSampleReceived;
    let nextStatus = stageForm.stageStatus;
    if (val === 'no' || stockVal === 'no') {
      nextStatus = 'On Hold';
    } else if (val === 'yes' && stockVal === 'yes') {
      nextStatus = 'Complete';
    } else if (val === 'yes' && !stockVal) {
      nextStatus = 'Work in Progress';
    } else if (!val) {
      nextStatus = stockVal === 'no' ? 'On Hold' : 'Work in Progress';
    }
    setStageForm((prev) => ({
      ...prev,
      prodSampleReceived: val,
      stageStatus: nextStatus,
    }));
  };

  const handlePrintingSampleReceivedChange = (val) => {
    let nextStatus = stageForm.stageStatus;
    if (val === 'no' || stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no') {
      nextStatus = 'On Hold';
    } else if (val === 'yes') {
      nextStatus = 'Complete';
    } else {
      nextStatus = 'Work in Progress';
    }
    setStageForm((prev) => ({
      ...prev,
      printingSampleReceived: val,
      stageStatus: nextStatus,
      ...(val === 'yes' ? { printingSampleNotReceivedCount: '' } : {}),
    }));
  };

  const handleReadyToPickSampleReceivedChange = (val) => {
    let nextStatus = stageForm.stageStatus;
    if (val === 'no') {
      nextStatus = 'On Hold';
    } else if (val === 'yes') {
      nextStatus = 'Complete';
    } else {
      nextStatus = 'Work in Progress';
    }
    setStageForm((prev) => ({
      ...prev,
      readyToPickSampleReceived: val,
      stageStatus: nextStatus,
      ...(val === 'yes' ? { readyToPickSampleNotReceivedCount: '' } : {}),
    }));
  };

  const handleCustomerApprovedChange = (val) => {
    let nextStatus = 'Work in Progress';
    if (val === 'yes') {
      nextStatus = 'Complete';
    } else if (val === 'no') {
      nextStatus = 'On Hold';
    }
    setStageForm((prev) => ({
      ...prev,
      customerApproved: val,
      stageStatus: nextStatus,
    }));
  };

  const handleCustomerPaymentStatusChange = (val) => {
    const totalOrderAmount = Number(orderApprovalData?.netAmount || orderApprovalData?.totalAmount || 0);
    let nextReceived = stageForm.amountReceived;
    let nextBalance = stageForm.balanceRemaining;

    if (val === 'fully_received') {
      nextReceived = totalOrderAmount > 0 ? totalOrderAmount : (nextReceived || 0);
      nextBalance = 0;
    } else if (val === 'not_received') {
      nextReceived = 0;
      nextBalance = totalOrderAmount > 0 ? totalOrderAmount : (nextBalance || 0);
    } else if (val === 'partial_received') {
      if (nextReceived === '' || Number(nextReceived) === 0 || (totalOrderAmount > 0 && Number(nextReceived) === totalOrderAmount)) {
        nextReceived = totalOrderAmount > 0 ? Math.round(totalOrderAmount * 0.5) : '';
      }
      nextBalance = totalOrderAmount > 0 ? Math.max(0, totalOrderAmount - (Number(nextReceived) || 0)) : '';
    }

    setStageForm((prev) => ({
      ...prev,
      paymentStatus: val,
      amountReceived: nextReceived,
      balanceRemaining: nextBalance,
    }));
  };

  const handleCustomerAmountReceivedChange = (val) => {
    const totalOrderAmount = Number(orderApprovalData?.netAmount || orderApprovalData?.totalAmount || 0);
    const num = Number(val) || 0;
    const calcBal = totalOrderAmount > 0 ? Math.max(0, totalOrderAmount - num) : '';
    setStageForm((prev) => ({
      ...prev,
      amountReceived: val,
      balanceRemaining: calcBal !== '' ? calcBal : prev.balanceRemaining,
    }));
  };

  const renderStageWorkflowCard = () => {
    if (!orderApprovalData) return null;
    const fromUrl = searchParams.get('from') || '';
    const isEmbroideryOrder = isOrderEmbroidery(orderApprovalData) || fromUrl.includes('/embroidery');
    let fromSub = '';
    if (fromUrl) {
      const match = fromUrl.match(/\/order\/(?:(?:dtf|embroidery)\/)?(sample|partial|complete)\/(.+)/);
      if (match && match[2]) {
        fromSub = match[2].split('?')[0];
      }
    }
    const urlStageMatch = fromUrl.match(/\/order\/(?:(?:dtf|embroidery)\/)?(sample|partial|complete)/);
    const currentOrderStage = (searchParams.get('stage') || (urlStageMatch ? urlStageMatch[1] : null) || orderApprovalData.orderStage || 'sample').toLowerCase();
    const currentSub = (orderApprovalData.subStage || 'order').toLowerCase().replace(/\s+/g, '-');
    let activeSub = fromSub || currentSub;
    if (fromUrl.includes('/pending-dispatch')) activeSub = 'pending-dispatch';
    else if (fromUrl.includes('/stock-dispatch')) activeSub = 'stock-dispatch';
    else if (fromUrl.includes('/vendor-received')) activeSub = 'vendor-received';
    else if (fromUrl.includes('/received-at-staging-room')) activeSub = 'received-at-staging-room';
    else if (fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) activeSub = 'received-at-staging-room';
    else if (fromUrl.includes('/ready-to-pick-production')) activeSub = 'ready-to-pick-production';
    else if (fromUrl.includes('/ready-to-pick-printing')) activeSub = 'ready-to-pick-printing';
    else if (fromUrl.includes('/customer-approval-awaiting')) activeSub = 'customer-approval-awaiting';
    else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) activeSub = 'staging-ground';
    else if (fromUrl.includes('/partial/staging-room') || fromUrl.includes('/staging-room')) activeSub = currentOrderStage === 'sample' ? 'staging-ground' : 'staging-room';
    else if (fromUrl.includes('/ready-to-pick-up')) activeSub = 'ready-to-pick-up';
    else if (fromUrl.includes('/ready-to-pick')) activeSub = 'ready-to-pick';
    else if (fromUrl.includes('/quality-check')) activeSub = 'quality-check';
    else if (fromUrl.includes('/packaging')) activeSub = 'packaging';
    else if (fromUrl.includes('/payment-confirmation')) activeSub = 'payment-confirmation';
    else if (fromUrl.includes('/delivery-pending')) activeSub = 'delivery-pending';
    else if (fromUrl.includes('/delivered')) activeSub = 'delivered';
    else if (fromUrl.includes('/customer-support')) activeSub = 'customer-support';
    else if (fromUrl.includes('/printing')) activeSub = 'printing';
    else if (fromUrl.includes('/stock')) activeSub = 'stock';
    else if (fromUrl.includes('/dtf-pending')) activeSub = 'dtf-pending';

    const isPickProduction = activeSub === 'ready-to-pick-production' || activeSub === 'ready-to-pick-prod';

    // Embroidery sub-stages
    const isEmbroideryPendingDispatch = isEmbroideryOrder && activeSub === 'pending-dispatch';
    const isEmbroideryStockDispatch = isEmbroideryOrder && activeSub === 'stock-dispatch';
    const isEmbroideryVendorReceived = isEmbroideryOrder && activeSub === 'vendor-received';
    const isEmbroideryVendorDispatch = isEmbroideryOrder && (activeSub === 'received-at-staging-room' || activeSub === 'vendor-dispatch-at-staging-room' || activeSub === 'vendor-dispatch');

    // Sample sub-stages
    const isSampleDtfPending = !isEmbroideryOrder && currentOrderStage === 'sample' && activeSub === 'dtf-pending';
    const isSampleStock = !isEmbroideryOrder && currentOrderStage === 'sample' && activeSub === 'stock';
    const isSampleReadyToPick = !isEmbroideryOrder && currentOrderStage === 'sample' && (activeSub === 'ready-to-pick' || activeSub === 'ready-to-pickup');
    const isSamplePrinting = !isEmbroideryOrder && currentOrderStage === 'sample' && activeSub === 'printing';
    const isSampleReadyToPickup = !isEmbroideryOrder && currentOrderStage === 'sample' && activeSub === 'ready-to-pick-up';
    const isSampleStagingGround = !isEmbroideryOrder && currentOrderStage === 'sample' && (activeSub === 'staging-ground' || activeSub === 'staging-room');
    const isSampleCustomerApproval = !isEmbroideryOrder && currentOrderStage === 'sample' && activeSub === 'customer-approval-awaiting';

    // Partial sub-stages
    const isPartialDtfPending = currentOrderStage === 'partial' && activeSub === 'dtf-pending';
    const isPartialStock = currentOrderStage === 'partial' && activeSub === 'stock';
    const isPartialPrinting = currentOrderStage === 'partial' && activeSub === 'printing';
    const isPartialQualityCheck = currentOrderStage === 'partial' && activeSub === 'quality-check';
    const isPartialPackaging = currentOrderStage === 'partial' && activeSub === 'packaging';
    const isPartialReadyToPickup = currentOrderStage === 'partial' && activeSub === 'ready-to-pick-up';
    const isPartialStagingRoom = currentOrderStage === 'partial' && activeSub === 'staging-room';
    const isPartialPaymentConfirmation = currentOrderStage === 'partial' && activeSub === 'payment-confirmation';

    // Complete sub-stages (delivery-pending, delivered, customer-support are also shared by Embroidery)
    const isCompleteDtfPending = currentOrderStage === 'complete' && activeSub === 'dtf-pending';
    const isCompleteStock = currentOrderStage === 'complete' && activeSub === 'stock';
    const isCompletePrinting = currentOrderStage === 'complete' && activeSub === 'printing';
    const isCompleteQualityCheck = currentOrderStage === 'complete' && activeSub === 'quality-check';
    const isCompletePackaging = currentOrderStage === 'complete' && activeSub === 'packaging';
    const isCompleteReadyToPickup = currentOrderStage === 'complete' && activeSub === 'ready-to-pick-up';
    const isCompleteStagingRoom = currentOrderStage === 'complete' && (activeSub === 'staging-room' || activeSub === 'staging-ground');
    const isCompleteDeliveryPending = (currentOrderStage === 'complete' || isEmbroideryOrder) && activeSub === 'delivery-pending';
    const isCompleteDelivered = (currentOrderStage === 'complete' || isEmbroideryOrder) && activeSub === 'delivered';
    const isCompleteCustomerSupport = (currentOrderStage === 'complete' || isEmbroideryOrder) && activeSub === 'customer-support';

    // Clearance check: awaiting clearance tasks for Partial or Complete
    const isAwaitingTaskClearance = (currentOrderStage === 'partial' || currentOrderStage === 'complete') &&
      (orderApprovalData.stockApproval?.status !== 'Approved' || orderApprovalData.productionApproval?.status !== 'Approved') &&
      (activeSub === 'order' || activeSub === 'leads');

    const isRecognizedWorkflowStage = Boolean(
      isPickProduction ||
      isEmbroideryPendingDispatch || isEmbroideryStockDispatch || isEmbroideryVendorReceived || isEmbroideryVendorDispatch ||
      isSampleDtfPending || isSampleStock || isSampleReadyToPick || isSamplePrinting || isSampleReadyToPickup || isSampleStagingGround || isSampleCustomerApproval ||
      isPartialDtfPending || isPartialStock || isPartialPrinting || isPartialQualityCheck || isPartialPackaging || isPartialReadyToPickup || isPartialStagingRoom || isPartialPaymentConfirmation ||
      isCompleteDtfPending || isCompleteStock || isCompletePrinting || isCompleteQualityCheck || isCompletePackaging || isCompleteReadyToPickup || isCompleteStagingRoom || isCompleteDeliveryPending || isCompleteDelivered || isCompleteCustomerSupport ||
      isAwaitingTaskClearance
    );

    const isFromPrintingOnwards = Boolean(
      isEmbroideryPendingDispatch || isEmbroideryStockDispatch || isEmbroideryVendorReceived || isEmbroideryVendorDispatch ||
      isSamplePrinting || isSampleReadyToPickup || isSampleStagingGround || isSampleCustomerApproval ||
      isPartialPrinting || isPartialQualityCheck || isPartialPackaging || isPartialReadyToPickup || isPartialStagingRoom || isPartialPaymentConfirmation ||
      isCompletePrinting || isCompleteQualityCheck || isCompletePackaging || isCompleteReadyToPickup || isCompleteStagingRoom || isCompleteDeliveryPending || isCompleteDelivered || isCompleteCustomerSupport
    );

    if (!isRecognizedWorkflowStage) {
      return null;
    }

    const isCurrentStageApproved = Boolean(
      // Embroidery
      (isEmbroideryOrder && activeSub === 'pending-dispatch' && (orderApprovalData.embroideryPendingDispatchData?.hasPendingReason === 'no' || ['stock-dispatch', 'vendor-received', 'received-at-staging-room', 'vendor-dispatch-at-staging-room', 'vendor-dispatch', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (isEmbroideryOrder && activeSub === 'stock-dispatch' && (orderApprovalData.embroideryStockDispatchData?.dispatchComplete || ['vendor-received', 'received-at-staging-room', 'vendor-dispatch-at-staging-room', 'vendor-dispatch', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (isEmbroideryOrder && activeSub === 'vendor-received' && (orderApprovalData.embroideryVendorReceivedData?.receivedComplete || ['received-at-staging-room', 'vendor-dispatch-at-staging-room', 'vendor-dispatch', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (isEmbroideryOrder && (activeSub === 'received-at-staging-room' || activeSub === 'vendor-dispatch-at-staging-room' || activeSub === 'vendor-dispatch') && (orderApprovalData.embroideryVendorDispatchData?.stagingReady || ['delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (isEmbroideryOrder && activeSub === 'delivery-pending' && (Boolean(orderApprovalData.completeDeliveryPendingData?.dispatchComplete) || ['delivered', 'customer-support'].includes(currentSub))) ||
      (isEmbroideryOrder && activeSub === 'delivered' && (Boolean(orderApprovalData.completeDeliveredData?.deliveryVerified) || currentSub === 'customer-support')) ||
      (isEmbroideryOrder && activeSub === 'customer-support' && Boolean(orderApprovalData.completeCustomerSupportData?.orderFulfilled || orderApprovalData.isCompleted || orderApprovalData.approvalStatus === 'Completed')) ||
      // Sample
      (activeSub === 'dtf-pending' && currentOrderStage === 'sample' && (['stock', 'ready-to-pick', 'printing', 'ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'].includes(currentSub) || currentOrderStage !== 'sample')) ||
      (activeSub === 'stock' && currentOrderStage === 'sample' && (['ready-to-pick', 'printing', 'ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'].includes(currentSub) || currentOrderStage !== 'sample')) ||
      ((activeSub === 'ready-to-pick' || activeSub === 'ready-to-pickup') && currentOrderStage === 'sample' && (orderApprovalData.stockHandoverComplete || ['printing', 'ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'].includes(currentSub) || currentOrderStage !== 'sample')) ||
      (activeSub === 'printing' && currentOrderStage === 'sample' && (orderApprovalData.printingStageData?.printingStatus === 'Complete' || ['ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'].includes(currentSub) || currentOrderStage !== 'sample')) ||
      (activeSub === 'ready-to-pick-up' && (['staging-ground', 'staging-room', 'customer-approval-awaiting'].includes(currentSub) || currentOrderStage !== 'sample')) ||
      ((activeSub === 'staging-ground' || activeSub === 'staging-room') && currentOrderStage === 'sample' && (orderApprovalData.sampleStagingGroundData?.orderRequirementMatch || currentSub === 'customer-approval-awaiting' || currentOrderStage !== 'sample')) ||
      (activeSub === 'customer-approval-awaiting' && (orderApprovalData.customerApprovalData?.customerApproved !== undefined || currentOrderStage !== 'sample')) ||
      // Partial
      (activeSub === 'dtf-pending' && currentOrderStage === 'partial' && (['stock', 'printing', 'quality-check', 'packaging', 'staging-room', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      (activeSub === 'stock' && currentOrderStage === 'partial' && (['printing', 'quality-check', 'packaging', 'staging-room', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      (activeSub === 'printing' && currentOrderStage === 'partial' && (orderApprovalData.partialPrintingData?.printingStatus === 'Complete' || ['quality-check', 'packaging', 'staging-room', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      (activeSub === 'quality-check' && currentOrderStage === 'partial' && (Boolean(orderApprovalData.partialQualityCheckData?.passedCount) || ['packaging', 'staging-room', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      (activeSub === 'packaging' && currentOrderStage === 'partial' && (Boolean(orderApprovalData.partialPackagingData?.packedCount) || ['ready-to-pick-up', 'staging-room', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      (activeSub === 'ready-to-pick-up' && currentOrderStage === 'partial' && (Boolean(orderApprovalData.printingHandoverComplete) || ['staging-room', 'staging-ground', 'payment-confirmation'].includes(currentSub) || currentOrderStage === 'complete')) ||
      ((activeSub === 'staging-room' || activeSub === 'staging-ground') && currentOrderStage === 'partial' && (Boolean(orderApprovalData.partialStagingRoomData?.dispatchReady) || currentSub === 'payment-confirmation' || currentOrderStage === 'complete')) ||
      (activeSub === 'payment-confirmation' && currentOrderStage === 'partial' && (Boolean(orderApprovalData.partialPaymentConfirmationData?.paymentVerified) || currentOrderStage === 'complete')) ||
      // Complete
      (activeSub === 'dtf-pending' && currentOrderStage === 'complete' && ['stock', 'printing', 'quality-check', 'packaging', 'ready-to-pick-up', 'staging-room', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub)) ||
      (activeSub === 'stock' && currentOrderStage === 'complete' && ['printing', 'quality-check', 'packaging', 'ready-to-pick-up', 'staging-room', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub)) ||
      (activeSub === 'printing' && currentOrderStage === 'complete' && (orderApprovalData.completePrintingData?.printingStatus === 'Complete' || ['quality-check', 'packaging', 'ready-to-pick-up', 'staging-room', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (activeSub === 'quality-check' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completeQualityCheckData?.passedCount) || ['packaging', 'ready-to-pick-up', 'staging-room', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (activeSub === 'packaging' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completePackagingData?.totalUnitsPacked) || ['ready-to-pick-up', 'staging-room', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (activeSub === 'ready-to-pick-up' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.printingHandoverComplete) || ['staging-room', 'staging-ground', 'delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      ((activeSub === 'staging-room' || activeSub === 'staging-ground') && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completeStagingRoomData?.dispatchReady) || ['delivery-pending', 'delivered', 'customer-support'].includes(currentSub))) ||
      (activeSub === 'delivery-pending' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completeDeliveryPendingData?.trackingNumber) || ['delivered', 'customer-support'].includes(currentSub))) ||
      (activeSub === 'delivered' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completeDeliveredData?.deliveredDate) || currentSub === 'customer-support')) ||
      (activeSub === 'customer-support' && currentOrderStage === 'complete' && (Boolean(orderApprovalData.completeCustomerSupportData?.clientRating || orderApprovalData.isCompleted || orderApprovalData.approvalStatus === 'Completed')))
    );

    const isPickPrinting = activeSub === 'ready-to-pick-printing';
    let stageTitle = 'Stage Workflow';
    if (isPickProduction) stageTitle = isCoordinator ? 'From Production' : 'Ready to Pick Up';
    else if (isPickPrinting) stageTitle = isCoordinator ? 'From Printing' : 'Ready to Pick Up';
    else if (activeSub === 'dtf-pending') stageTitle = 'DTF Pending';
    else if (activeSub === 'stock') stageTitle = 'Stock';
    else if (activeSub === 'printing') stageTitle = 'Printing';
    else if (activeSub === 'ready-to-pick' || activeSub === 'ready-to-pickup') stageTitle = isCoordinator ? 'From Stock' : 'Ready to Pick';
    else if (activeSub === 'ready-to-pick-up') {
      if (isCoordinator) {
        stageTitle = currentOrderStage === 'sample'
          ? 'From Printing'
          : currentOrderStage === 'complete'
            ? 'From Packaging to Ready to Deliver'
            : 'From Packaging';
      } else {
        stageTitle = 'Ready to Pick Up';
      }
    }
    else if (activeSub === 'pending-dispatch') stageTitle = 'Pending Dispatch';
    else if (activeSub === 'stock-dispatch') stageTitle = 'Stock Dispatch';
    else if (activeSub === 'vendor-received') stageTitle = 'Vendor Received';
    else if (activeSub === 'received-at-staging-room' || activeSub === 'vendor-dispatch-at-staging-room' || activeSub === 'vendor-dispatch') stageTitle = 'Received at Staging Room';
    else if (activeSub === 'staging-ground' || activeSub === 'staging-room') stageTitle = 'Staging Room';
    else if (activeSub === 'customer-approval-awaiting') stageTitle = 'Customer Approval';
    else if (activeSub === 'quality-check') stageTitle = 'Quality Check';
    else if (activeSub === 'packaging') stageTitle = 'Packaging';
    else if (activeSub === 'payment-confirmation') stageTitle = 'Payment Confirmation';
    else if (activeSub === 'delivery-pending') stageTitle = 'Ready to Deliver';
    else if (activeSub === 'delivered') stageTitle = 'Delivered';
    else if (activeSub === 'customer-support') stageTitle = 'Customer Support';

    const itemsList = Array.isArray(orderApprovalData.items) ? orderApprovalData.items : [];
    const uniqueItemNames = Array.from(
      new Set(
        itemsList
          .map((it) => (it.item || it.itemDescription || it.description || it.name || '').trim())
          .filter(Boolean)
      )
    );
    const displayItemName = uniqueItemNames.length > 0 ? uniqueItemNames.join(', ') : 'Item';

    const stockSampleCount = (orderApprovalData.stockTaskData?.sampleDeduction !== undefined && Number(orderApprovalData.stockTaskData.sampleDeduction) > 0)
      ? Number(orderApprovalData.stockTaskData.sampleDeduction)
      : (orderApprovalData.sampleStagingGroundData?.givenForSample !== undefined && Number(orderApprovalData.sampleStagingGroundData.givenForSample) > 0)
        ? Number(orderApprovalData.sampleStagingGroundData.givenForSample)
        : (orderApprovalData.stockTaskData?.receivedCount !== undefined && Number(orderApprovalData.stockTaskData.receivedCount) > 0)
          ? Number(orderApprovalData.stockTaskData.receivedCount)
          : (orderApprovalData.sampleReadyToPickUpData?.readyToPickupCount !== undefined && Number(orderApprovalData.sampleReadyToPickUpData.readyToPickupCount) > 0)
            ? Number(orderApprovalData.sampleReadyToPickUpData.readyToPickupCount)
            : (Array.isArray(orderApprovalData.itemsStockData) && orderApprovalData.itemsStockData.some((it) => Number(it.sampleDeduction) > 0))
              ? orderApprovalData.itemsStockData.reduce((acc, it) => acc + (Number(it.sampleDeduction) || 0), 0)
              : 1;

    const prodSampleCount = (orderApprovalData.productionTaskData?.sampleLogosCount !== undefined && Number(orderApprovalData.productionTaskData.sampleLogosCount) > 0)
      ? Number(orderApprovalData.productionTaskData.sampleLogosCount)
      : (orderApprovalData.productionTaskData?.logosForSample !== undefined && Number(orderApprovalData.productionTaskData.logosForSample) > 0)
        ? Number(orderApprovalData.productionTaskData.logosForSample)
        : (orderApprovalData.productionTaskData?.givingForSample !== undefined && Number(orderApprovalData.productionTaskData.givingForSample) > 0)
          ? Number(orderApprovalData.productionTaskData.givingForSample)
          : (orderApprovalData.productionTaskData?.logosCutGiven !== undefined && Number(orderApprovalData.productionTaskData.logosCutGiven) > 0)
            ? Number(orderApprovalData.productionTaskData.logosCutGiven)
            : 1;

    const stockSampleLabel = `Stock Sample Received? (${stockSampleCount} pcs)`;
    const prodSampleLabel = `Production Logo Received? (${prodSampleCount} pcs)`;

    const printingSampleCount = isPartialReadyToPickup
      ? (Number(orderApprovalData.partialPackagingData?.packedCount) ||
        Number(orderApprovalData.partialPrintingData?.printedCount) ||
        Number(orderApprovalData.customerApprovalData?.partialQuantity) ||
        1)
      : isCompleteReadyToPickup
        ? (Number(orderApprovalData.completePackagingData?.totalUnitsPacked) ||
          Number(orderApprovalData.completePrintingData?.printedCount) ||
          Number(orderApprovalData.stockTaskData?.batchQuantity) ||
          Number(orderApprovalData.totalQuantity) ||
          1)
        : (orderApprovalData.printingStageData?.readyToPickupCount !== undefined
          ? Number(orderApprovalData.printingStageData.readyToPickupCount)
          : (orderApprovalData.printingStageData?.printedCount !== undefined
            ? Number(orderApprovalData.printingStageData.printedCount)
            : (orderApprovalData.printingStageData?.receivedCount !== undefined
              ? Number(orderApprovalData.printingStageData.receivedCount)
              : stockSampleCount || 1)));

    const readyToPickSampleCount = orderApprovalData.sampleReadyToPickUpData?.stagingCount !== undefined
      ? Number(orderApprovalData.sampleReadyToPickUpData.stagingCount)
      : (orderApprovalData.sampleReadyToPickUpData?.readyToPickupCount !== undefined
        ? Number(orderApprovalData.sampleReadyToPickUpData.readyToPickupCount)
        : (orderApprovalData.sampleReadyToPickUpData?.verifiedPickupCount !== undefined
          ? Number(orderApprovalData.sampleReadyToPickUpData.verifiedPickupCount)
          : printingSampleCount || 1));

    const isPickStage = activeSub === 'ready-to-pick' || activeSub === 'ready-to-pick-up' || activeSub === 'ready-to-pickup' || isPickProduction;
    let pickFromLabel = 'Stock Room';
    let deliverToLabel = 'Printing Section';
    if (isPickProduction) {
      pickFromLabel = 'Production Staging Room';
      deliverToLabel = currentOrderStage === 'sample' ? 'Sample Printing Line' : 'Bulk Printing Line';
    } else if (activeSub === 'ready-to-pick' || activeSub === 'ready-to-pickup') {
      pickFromLabel = 'Stock Room (Verified)';
      deliverToLabel = 'Production Printing Floor (Sample Printing Line)';
    } else if (activeSub === 'ready-to-pick-up') {
      if (currentOrderStage === 'sample') {
        pickFromLabel = 'Printing Department';
        deliverToLabel = 'Staging Room (for Client Approval)';
      } else if (currentOrderStage === 'partial') {
        pickFromLabel = 'Packaging Line';
        deliverToLabel = 'Staging Room';
      } else {
        pickFromLabel = 'Packaging Line';
        deliverToLabel = 'Ready to Deliver / Dispatch';
      }
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* SINGLE UNIFIED FORM CARD */}
        <div
          className="form-card"
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '24px',
            marginBottom: '0px',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
          }}
        >
          {/* Stage Header: Clean Icon + Title, NO description */}
          <div
            className="form-card-header"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '20px',
              paddingBottom: '14px',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Package size={18} color="#1e293b" />
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#1e293b' }}>
                {stageTitle}
              </h3>
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>
              Stage Status: <span style={{
                color: isCurrentStageApproved
                  ? '#059669'
                  : stageForm.stageStatus === 'Complete'
                    ? '#059669'
                    : stageForm.stageStatus === 'On Hold'
                      ? '#dc2626'
                      : '#d97706',
                fontWeight: 700
              }}>
                {isCurrentStageApproved ? 'Approved & Advanced' : (stageForm.stageStatus || 'In Progress')}
              </span>
            </div>
          </div>

          {/* DIRECTIONAL PICKUP & HANDOVER ROUTE BANNER */}
          {isPickStage && (
            <div className="coord-handover-banner">
              <div className="coord-handover-steps">
                <span className="coord-pick-chip">
                  Pick From: {pickFromLabel}
                </span>

                <ArrowRight size={16} color="#64748b" />

                <span className="coord-deliver-chip">
                  Deliver To: {deliverToLabel}
                </span>
              </div>

              <div className="coord-handover-meta">
                <span>Handover Step</span>
              </div>
            </div>
          )}

          {/* 1. ORDER & LEAD DETAILS (4-column grid) */}
          <div className="form-grid-4" style={{ marginBottom: '20px' }}>
            <div className="form-field">
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Order ID</label>
              <input
                type="text"
                readOnly
                value={orderApprovalData.orderId || (orderApprovalData._id ? `ORD-${String(orderApprovalData._id).slice(-5).toUpperCase()}` : 'ORD-00000')}
                className="read-only-input bold"
                style={{ fontSize: '14px', background: 'rgba(0,0,0,0.02)', color: '#0f172a' }}
              />
            </div>
            <div className="form-field">
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Employee Name</label>
              <input
                type="text"
                readOnly
                value={orderApprovalData.employeeName || 'Sales Executive'}
                className="read-only-input bold"
                style={{ fontSize: '14px', background: 'rgba(0,0,0,0.02)', color: '#0f172a' }}
              />
            </div>
            {orderApprovalData.backupEmployee && (
              <div className="form-field">
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Back Up Employee</label>
                <input
                  type="text"
                  readOnly
                  value={orderApprovalData.backupEmployee}
                  className="read-only-input bold"
                  style={{ fontSize: '14px', background: 'rgba(0,0,0,0.02)', color: '#4338ca' }}
                />
              </div>
            )}
            <div className="form-field">
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Company Name</label>
              <input
                type="text"
                readOnly
                value={orderApprovalData.companyName || orderApprovalData.clientName || '-'}
                className="read-only-input bold"
                style={{ fontSize: '14px', background: 'rgba(0,0,0,0.02)', color: '#0f172a' }}
              />
            </div>
            <div className="form-field">
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Date</label>
              <input
                type="text"
                readOnly
                value={orderApprovalData.createdAt ? new Date(orderApprovalData.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                className="read-only-input bold"
                style={{ fontSize: '14px', background: 'rgba(0,0,0,0.02)', color: '#0f172a' }}
              />
            </div>
          </div>

          {/* PRODUCTION LOGO & CLEARANCE DETAILS CARD */}
          {isPickProduction && (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '18px 20px',
                marginBottom: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '15px', color: '#1e293b' }}>
                  <Sparkles size={18} color="#d97706" />
                  <span>Production Room Clearance &amp; Logo Details</span>
                </div>
                <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', borderRadius: '6px', padding: '4px 12px', fontSize: '12px', fontWeight: 700 }}>
                  ✓ Production Staging Room Approved
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', fontSize: '13.5px', color: '#334155' }}>
                <div>Logo Name: <strong>{orderApprovalData.logoName || 'Plain / No Logo'}</strong></div>
                <div>Logos Printed: <strong>{orderApprovalData.productionTaskData?.logosPrinted || orderApprovalData.totalQuantity || 1} pcs</strong></div>
                <div>Logos Cut &amp; Given: <strong>{orderApprovalData.productionTaskData?.logosCutGiven || orderApprovalData.productionTaskData?.sampleLogosCount || orderApprovalData.productionTaskData?.logosGivenForCutting || orderApprovalData.totalQuantity || 1} pcs</strong></div>
                <div>Approved By: <strong>{orderApprovalData.productionApproval?.author || 'Marcus Vance (Production Lead)'}</strong></div>
                <div>Approval Date: <strong>{orderApprovalData.productionApproval?.updatedAt ? new Date(orderApprovalData.productionApproval.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recently Cleared'}</strong></div>
              </div>

              {(orderApprovalData.logoDesign || orderApprovalData.attachment || orderApprovalData.digitalDesign || (Array.isArray(orderApprovalData.logoDesignFiles) && orderApprovalData.logoDesignFiles.length > 0) || (Array.isArray(orderApprovalData.digitalDesignFiles) && orderApprovalData.digitalDesignFiles.length > 0)) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
                  {(orderApprovalData.logoDesignFiles?.[0]?.data || orderApprovalData.logoDesign || orderApprovalData.attachment) && (
                    <button
                      type="button"
                      onClick={() =>
                        openAttachmentPreview(
                          orderApprovalData.logoDesignFiles?.[0]?.data || orderApprovalData.logoDesign || orderApprovalData.attachment,
                          orderApprovalData.logoDesignFiles?.[0]?.name || orderApprovalData.logoDesignName || orderApprovalData.attachmentName || 'Logo Design'
                        )
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        color: '#2563eb',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Paperclip size={14} />
                      <span>Logo Design: {orderApprovalData.logoDesignFiles?.[0]?.name || orderApprovalData.logoDesignName || orderApprovalData.attachmentName || 'View File'}</span>
                    </button>
                  )}
                  {(orderApprovalData.digitalDesignFiles?.[0]?.data || orderApprovalData.digitalDesign) && (
                    <button
                      type="button"
                      onClick={() =>
                        openAttachmentPreview(
                          orderApprovalData.digitalDesignFiles?.[0]?.data || orderApprovalData.digitalDesign,
                          orderApprovalData.digitalDesignFiles?.[0]?.name || orderApprovalData.digitalDesignName || 'Digital Design'
                        )
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        color: '#2563eb',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <Paperclip size={14} />
                      <span>Digital Design: {orderApprovalData.digitalDesignFiles?.[0]?.name || orderApprovalData.digitalDesignName || 'View File'}</span>
                    </button>
                  )}
                </div>
              )}

              {orderApprovalData.productionApproval?.note && (
                <div style={{ marginTop: '12px', fontSize: '13px', color: '#334155', background: '#ffffff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <strong>Production Remarks:</strong> &ldquo;{orderApprovalData.productionApproval.note}&rdquo;
                </div>
              )}
            </div>
          )}

          {/* 2. ALL ITEMS ATTACHED IN LEAD TABLE */}
          {(() => {
            const hasSublimation = itemsList.some(
              (it) =>
                String(it.printingType || '').toLowerCase().trim() === 'sublimation' ||
                (it.sublimation && it.sublimation !== '-' && it.sublimation !== '') ||
                (it.sublimationOption && it.sublimationOption !== '-' && it.sublimationOption !== '')
            );

            const isPartialStage = currentOrderStage === 'partial';
            const isCompleteStage = currentOrderStage === 'complete';
            const isSampleStage = currentOrderStage === 'sample';

            const allocatedStockItems = Array.isArray(orderApprovalData.stockTaskData?.itemsStockData)
              ? orderApprovalData.stockTaskData.itemsStockData
              : [];
            const partialStockItems = Array.isArray(orderApprovalData.stockTaskData?.partialItemsStockData)
              ? orderApprovalData.stockTaskData.partialItemsStockData
              : [];

            const totalOrderQuantity = Number(orderApprovalData.totalQuantity) || itemsList.reduce((s, it) => s + (Number(it.quantity) || 0), 0) || 100;
            const explicitPartialQty = Number(orderApprovalData.customerApprovalData?.partialQuantity);
            const partialTargetQty = explicitPartialQty > 0
              ? explicitPartialQty
              : (Number(orderApprovalData.stockTaskData?.batchQuantity) || Number(orderApprovalData.productionTaskData?.batchQuantity) || (isPartialStage || isCompleteStage ? 50 : 50));
            const completeTargetQty = Math.max(0, totalOrderQuantity - partialTargetQty);

            const getStageAllocatedQty = (item, idx) => {
              const fullQty = Number(item.quantity) || 0;
              const stockAlloc = allocatedStockItems.find(
                (it, i) => (it.id && (it.id === item.id || it.id === item._id)) || i === idx
              ) || allocatedStockItems[idx] || {};

              const pAlloc = partialStockItems.find(
                (it, i) => (it.id && (it.id === item.id || it.id === item._id)) || i === idx
              ) || partialStockItems[idx];

              let partialFulfilled = 0;
              if (pAlloc && pAlloc.sampleDeduction !== undefined && pAlloc.sampleDeduction !== '') {
                partialFulfilled = Number(pAlloc.sampleDeduction) || 0;
              } else if (stockAlloc && stockAlloc.partialDeduction !== undefined) {
                partialFulfilled = Number(stockAlloc.partialDeduction) || 0;
              } else if (isCompleteStage) {
                if (stockAlloc.sampleDeduction !== undefined && stockAlloc.partialDeduction !== undefined) {
                  partialFulfilled = Math.max(0, fullQty - Number(stockAlloc.sampleDeduction));
                } else if (explicitPartialQty > 0) {
                  partialFulfilled = idx === 0 ? Math.min(fullQty, explicitPartialQty) : 0;
                }
              } else if (isPartialStage) {
                if (stockAlloc.sampleDeduction !== undefined) {
                  partialFulfilled = Number(stockAlloc.sampleDeduction) || 0;
                } else if (explicitPartialQty > 0) {
                  partialFulfilled = idx === 0 ? Math.min(fullQty, explicitPartialQty) : 0;
                }
              }

              if (isPartialStage) {
                return Math.min(fullQty, partialFulfilled);
              }
              if (isCompleteStage) {
                if (stockAlloc.remainingToComplete !== undefined) {
                  return Number(stockAlloc.remainingToComplete) || 0;
                }
                if (stockAlloc.sampleDeduction !== undefined && stockAlloc.partialDeduction !== undefined) {
                  return Number(stockAlloc.sampleDeduction) || 0;
                }
                return Math.max(0, fullQty - partialFulfilled);
              }
              if (isSampleStage) {
                return stockAlloc?.sampleDeduction !== undefined ? Number(stockAlloc.sampleDeduction) : (idx === 0 ? stockSampleCount : 0);
              }
              return fullQty;
            };

            const itemsPrintingNow = itemsList.filter((it, idx) => getStageAllocatedQty(it, idx) > 0);
            const printingItemsSummary = itemsPrintingNow
              .map((it, idx) => `${getStageAllocatedQty(it, itemsList.indexOf(it))} pcs ${it.item || 'Item'} (${it.color || ''} ${it.size || ''})`.trim())
              .join(', ');

            return (
              <div style={{ marginBottom: '20px' }}>
                {isPartialStage && (
                  <div style={{
                    marginBottom: '14px',
                    padding: '12px 16px',
                    borderRadius: '8px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Printer size={18} color="#15803d" />
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#166534' }}>
                          Partial Run Printing Scope: {partialTargetQty} pcs Total
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#15803d', marginTop: '2px' }}>
                          Items To Print in Partial Stage: <strong>{printingItemsSummary || `${partialTargetQty} pcs`}</strong>
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#166534', background: '#dcfce7', padding: '4px 10px', borderRadius: '6px', border: '1px solid #86efac' }}>
                      Partial Batch
                    </div>
                  </div>
                )}

                {isCompleteStage && (
                  <div style={{
                    marginBottom: '14px',
                    padding: '12px 16px',
                    borderRadius: '8px',
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Printer size={18} color="#15803d" />
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: 700, color: '#166534' }}>
                          Complete Run Printing Scope: {completeTargetQty} pcs Total
                        </div>
                        <div style={{ fontSize: '12.5px', color: '#15803d', marginTop: '2px' }}>
                          Items To Print in Complete Stage: <strong>{printingItemsSummary || `${completeTargetQty} pcs`}</strong>
                        </div>
                      </div>
                    </div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#166534', background: '#dcfce7', padding: '4px 10px', borderRadius: '6px', border: '1px solid #86efac' }}>
                      Complete Batch
                    </div>
                  </div>
                )}

                <div className="table-responsive" style={{ overflowX: 'auto' }}>
                  <table className="items-review-table stock-review-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                        <th style={{ minWidth: '36px', textAlign: 'center', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>S.N</th>
                        <th style={{ minWidth: '110px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Item Description</th>
                        <th style={{ minWidth: '85px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Printing Type</th>
                        {hasSublimation && (
                          <th style={{ minWidth: '75px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Sublimation</th>
                        )}
                        <th style={{ minWidth: '75px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Fabric</th>
                        <th style={{ minWidth: '70px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Total Qty</th>
                        {isPartialStage && (
                          <th style={{ minWidth: '140px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 700, color: '#047857' }}>
                            For Partial Printing
                          </th>
                        )}
                        {isCompleteStage && (
                          <th style={{ minWidth: '140px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 700, color: '#047857' }}>
                            For Complete Printing
                          </th>
                        )}
                        <th style={{ minWidth: '50px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Size</th>
                        <th style={{ minWidth: '65px', padding: '10px 8px', fontSize: '12.5px', fontWeight: 600 }}>Color</th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemsList.length === 0 ? (
                        <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ textAlign: 'center', padding: '10px 8px', fontSize: '13.5px' }}>1</td>
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>{orderApprovalData.item || 'Apparel Item'}</td>
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{formatPrintingType(orderApprovalData.printingType)}</td>
                          {hasSublimation && (
                            <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>-</td>
                          )}
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{orderApprovalData.fabric || '-'}</td>
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>{orderApprovalData.totalQuantity || 0} pcs</td>
                          {isPartialStage && (
                            <td style={{ padding: '10px 8px', fontSize: '13.5px' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 8px', borderRadius: '5px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', fontWeight: 700, fontSize: '12.5px' }}>
                                ✓ {partialTargetQty} pcs (Printing Now)
                              </span>
                            </td>
                          )}
                          {isCompleteStage && (
                            <td style={{ padding: '10px 8px', fontSize: '13.5px' }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 8px', borderRadius: '5px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', fontWeight: 700, fontSize: '12.5px' }}>
                                ✓ {completeTargetQty} pcs (Printing Now)
                              </span>
                            </td>
                          )}
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>-</td>
                          <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>-</td>
                        </tr>
                      ) : (
                        itemsList.map((item, idx) => {
                          const stageQty = getStageAllocatedQty(item, idx);
                          const isBeingPrinted = stageQty > 0;

                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: (isPartialStage || isCompleteStage) && isBeingPrinted ? '#f0fdf4' : 'transparent' }}>
                              <td style={{ textAlign: 'center', padding: '10px 8px', fontSize: '13.5px', color: '#64748b' }}>{idx + 1}</td>
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>{item.item || 'Apparel Item'}</td>
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{formatPrintingType(item.printingType)}</td>
                              {hasSublimation && (
                                <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{item.sublimation || item.sublimationOption || '-'}</td>
                              )}
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{item.fabric || '-'}</td>
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>{item.quantity ? `${item.quantity} pcs` : '-'}</td>
                              {isPartialStage && (
                                <td style={{ padding: '10px 8px', fontSize: '13.5px' }}>
                                  {isBeingPrinted ? (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 8px', borderRadius: '5px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', fontWeight: 700, fontSize: '12.5px' }}>
                                      ✓ {stageQty} pcs (Printing Now)
                                    </span>
                                  ) : (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: '5px', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}>
                                      0 pcs (In Complete Stage)
                                    </span>
                                  )}
                                </td>
                              )}
                              {isCompleteStage && (
                                <td style={{ padding: '10px 8px', fontSize: '13.5px' }}>
                                  {isBeingPrinted ? (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 8px', borderRadius: '5px', background: '#dcfce7', border: '1px solid #86efac', color: '#15803d', fontWeight: 700, fontSize: '12.5px' }}>
                                      ✓ {stageQty} pcs (Printing Now)
                                    </span>
                                  ) : (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 8px', borderRadius: '5px', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}>
                                      0 pcs (Delivered in Partial)
                                    </span>
                                  )}
                                </td>
                              )}
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{item.size || '-'}</td>
                              <td style={{ padding: '10px 8px', fontSize: '13.5px', color: '#334155' }}>{item.color || '-'}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* 3. STAGE EXECUTION & VERIFICATION CONTROLS (Clean neutral styling, NO color grading) */}

          {/* DTF PENDING (Sample, Partial, Complete) */}
          {(isSampleDtfPending || isPartialDtfPending || isCompleteDtfPending) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b' }}>
                  DTF Film Preparation &amp; Verification
                </div>
                <div style={{ fontSize: '13px', color: '#475569' }}>
                  Ensure DTF film printing, artwork sizing, and colors are verified before apparel heat press.
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '13.5px', color: '#1e293b' }}>
                  <input
                    type="checkbox"
                    checked={true}
                    readOnly
                    style={{ accentColor: '#2563eb', transform: 'scale(1.2)' }}
                  />
                  <span>DTF films prepared, printed, and ready for apparel application</span>
                </label>
              </div>
            </div>
          )}

          {/* STOCK (Sample, Partial, Complete) */}
          {(isSampleStock || isPartialStock || isCompleteStock) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b' }}>
                  Stock Allocation &amp; Inventory Verification
                </div>
                <div style={{ fontSize: '13px', color: '#475569' }}>
                  Verify physical inventory availability for all attached items in lead.
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '13.5px', color: '#1e293b' }}>
                  <input
                    type="checkbox"
                    checked={true}
                    readOnly
                    style={{ accentColor: '#2563eb', transform: 'scale(1.2)' }}
                  />
                  <span>Stock verified and allocated for printing stage</span>
                </label>
              </div>
            </div>
          )}

          {/* SAMPLE -> PRINTING */}
          {isSamplePrinting && (
            <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Printer size={17} />
                  Printing
                </h4>
              </div>

              {/* Printing Status Dropdown & On Hold Fields */}
              <div style={{ marginBottom: '18px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'grid', gridTemplateColumns: stageForm.stageStatus === 'On Hold' ? 'repeat(auto-fit, minmax(200px, 1fr))' : '1fr', gap: '14px' }}>
                  <div className="form-field">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Status:
                    </label>
                    <select
                      id="select-printing-stage-status"
                      value={stageForm.stageStatus || 'Work in Progress'}
                      onChange={(e) => setStageForm({ ...stageForm, stageStatus: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        color: stageForm.stageStatus === 'On Hold' ? '#dc2626' : stageForm.stageStatus === 'Complete' ? '#16a34a' : '#0f172a',
                        cursor: 'pointer',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    >
                      <option value="Work in Progress">Work in Progress</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Complete">Complete</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>

                  {stageForm.stageStatus === 'On Hold' && (
                    <>
                      <div className="form-field">
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#dc2626', marginBottom: '6px' }}>
                          T-Shirts on Hold (pcs):
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Enter T-shirts count..."
                          value={stageForm.tshirtsOnHoldCount}
                          onChange={(e) => setStageForm({ ...stageForm, tshirtsOnHoldCount: e.target.value })}
                          style={{
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1px solid #fca5a5',
                            background: '#ffffff',
                            fontSize: '13.5px',
                            color: '#0f172a',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>

                      <div className="form-field">
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#dc2626', marginBottom: '6px' }}>
                          Logos on Hold (pcs):
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Enter logos count..."
                          value={stageForm.logosOnHoldCount}
                          onChange={(e) => setStageForm({ ...stageForm, logosOnHoldCount: e.target.value })}
                          style={{
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1px solid #fca5a5',
                            background: '#ffffff',
                            fontSize: '13.5px',
                            color: '#0f172a',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Questions 1 & 2: Stock Room & Production Team Samples */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '18px' }}>
                {/* Q1: Stock Room */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    {stockSampleLabel}
                  </label>
                  <select
                    id="select-stock-sample-received"
                    value={stageForm.stockSampleReceived || ''}
                    onChange={(e) => handleStockSampleReceivedChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.stockSampleReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.stockSampleNotReceivedCount}
                        onChange={(e) => setStageForm({ ...stageForm, stockSampleNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Q2: Production Team */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    {prodSampleLabel}
                  </label>
                  <select
                    id="select-prod-sample-received"
                    value={stageForm.prodSampleReceived || ''}
                    onChange={(e) => handleProdSampleReceivedChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.prodSampleReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.prodSampleNotReceivedCount}
                        onChange={(e) => setStageForm({ ...stageForm, prodSampleNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Questions 3, 4, 5: Item Printed?, Printed (pcs), Ready to Pick Up (pcs) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
                {/* Q3: Item Printed? */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    {displayItemName} Printed?
                  </label>
                  <select
                    id="select-item-printed"
                    value={stageForm.itemPrinted || 'yes'}
                    onChange={(e) => setStageForm({ ...stageForm, itemPrinted: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>

                {/* Q4: Printed (pcs) */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Printed (pcs)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stageForm.printedCount !== undefined ? stageForm.printedCount : stageForm.receivedCount}
                    onChange={(e) => setStageForm({ ...stageForm, printedCount: e.target.value, receivedCount: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      background: '#ffffff',
                      color: '#0f172a',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {/* Q5: Ready to Pick Up (pcs) */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Ready to Pick Up (pcs)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stageForm.readyToPickupCount}
                    onChange={(e) => setStageForm({ ...stageForm, readyToPickupCount: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      background: '#ffffff',
                      color: '#0f172a',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SAMPLE -> FROM STOCK (COORDINATOR HANDOVER) */}
          {isSampleReadyToPick && (
            <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={17} />
                  From Stock — Coordinator Task Handover
                </h4>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '6px', background: '#dcfce7', color: '#15803d', border: '1px solid #86efac' }}>
                    ✓ Department Clearances Approved
                  </span>
                  <span style={{ fontSize: '12px', fontWeight: 700, padding: '4px 10px', borderRadius: '6px', background: '#f3e8ff', color: '#7e22ce', border: '1px solid #d8b4fe' }}>
                    Coordinator Action
                  </span>
                </div>
              </div>

              {/* Form Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                {/* Q1: Stock Sample Received? */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Stock Sample Received? ({stockSampleCount} pcs)
                  </label>
                  <select
                    id="select-stock-sample-received-coord"
                    value={stageForm.stockSampleReceived || ''}
                    onChange={(e) => setStageForm({ ...stageForm, stockSampleReceived: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.stockSampleReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.stockSampleNotReceivedCount || ''}
                        onChange={(e) => setStageForm({ ...stageForm, stockSampleNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Q2: Handover Destination */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Deliver To Destination
                  </label>
                  <input
                    type="text"
                    readOnly
                    value="Production Printing Floor (Sample Printing Line)"
                    className="read-only-input"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #bbf7d0',
                      background: '#f0fdf4',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      color: '#15803d',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Department Clearances Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px', marginTop: '12px' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#047857', marginBottom: '4px' }}>
                    ✓ TASK 1 — STOCK ROOM MANAGER
                  </div>
                  <div style={{ fontSize: '13px', color: '#1e293b' }}>
                    Elena Rostova: <strong>Approved</strong> ({stockSampleCount} pcs allocated)
                  </div>
                  {orderApprovalData.stockApproval?.note && (
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                      &ldquo;{orderApprovalData.stockApproval.note}&rdquo;
                    </div>
                  )}
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#047857', marginBottom: '4px' }}>
                    ✓ TASK 2 — PRODUCTION ROOM MANAGER
                  </div>
                  <div style={{ fontSize: '13px', color: '#1e293b' }}>
                    Marcus Vance: <strong>Approved</strong> ({prodSampleCount} logos cut &amp; ready)
                  </div>
                  {orderApprovalData.productionApproval?.note && (
                    <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                      &ldquo;{orderApprovalData.productionApproval.note}&rdquo;
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SAMPLE / PARTIAL / COMPLETE -> READY TO PICK UP (FROM PRINTING / FROM PACKAGING) */}
          {(isSampleReadyToPickup || isPartialReadyToPickup || isCompleteReadyToPickup) && (
            <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={17} />
                  {isCompleteReadyToPickup && isCoordinator
                    ? 'From Packaging to Ready to Deliver'
                    : isPartialReadyToPickup && isCoordinator
                      ? 'From Packaging to Staging Room'
                      : 'Ready to Pick Up'}
                </h4>
              </div>

              {/* Form Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '16px' }}>
                {/* Q1: Sample / Batch Received from Printing / Packaging? */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    {(isPartialReadyToPickup || isCompleteReadyToPickup)
                      ? `Batch Received from Packaging? (${printingSampleCount} pcs)`
                      : `Sample Received from Printing? (${printingSampleCount} pcs)`}
                  </label>
                  <select
                    id="select-printing-sample-received"
                    value={stageForm.printingSampleReceived || ''}
                    onChange={(e) => handlePrintingSampleReceivedChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.printingSampleReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.printingSampleNotReceivedCount}
                        onChange={(e) => setStageForm({ ...stageForm, printingSampleNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Q2: How many final sample / units for staging room */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    {(isPartialReadyToPickup || isCompleteReadyToPickup) ? 'Final Units for Staging Room (pcs)' : 'Final Samples for Staging Room (pcs)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stageForm.stagingCount !== undefined ? stageForm.stagingCount : stageForm.readyToPickupCount}
                    onChange={(e) => setStageForm({ ...stageForm, stagingCount: e.target.value, readyToPickupCount: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      background: '#ffffff',
                      color: '#0f172a',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              {/* Q3: All garments/items match client order specifications? (Radio Yes/No) */}
              <div className="form-field" style={{ marginTop: '12px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                  All garments/items match client order specifications?
                </label>
                <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>
                    <input
                      type="radio"
                      name="sampleRequirementMatch"
                      value="yes"
                      checked={stageForm.sampleRequirementMatch !== false && stageForm.sampleRequirementMatch !== 'no'}
                      onChange={() => setStageForm((prev) => ({
                        ...prev,
                        sampleRequirementMatch: true,
                        stageStatus: prev.printingSampleReceived === 'yes' ? 'Complete' : 'Work in Progress',
                      }))}
                      style={{ accentColor: '#2563eb', cursor: 'pointer' }}
                    />
                    <span>Yes</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>
                    <input
                      type="radio"
                      name="sampleRequirementMatch"
                      value="no"
                      checked={stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no'}
                      onChange={() => setStageForm((prev) => ({
                        ...prev,
                        sampleRequirementMatch: false,
                        stageStatus: 'On Hold',
                      }))}
                      style={{ accentColor: '#2563eb', cursor: 'pointer' }}
                    />
                    <span>No</span>
                  </label>
                </div>
              </div>

              <StageAttachmentField
                showPrevious={false}
                showUpload={true}
                attachments={stageForm.readyToPickUpAttachments || []}
                uploadLabel="Coordinator Handover Attachments (Optional):"
                inputId="omCoordReadyToPickUpUploadInput"
                onAddFiles={(files) =>
                  setStageForm((prev) => ({
                    ...prev,
                    readyToPickUpAttachments: [...(prev.readyToPickUpAttachments || []), ...files],
                  }))
                }
                onRemoveFile={(idx) =>
                  setStageForm((prev) => ({
                    ...prev,
                    readyToPickUpAttachments: (prev.readyToPickUpAttachments || []).filter((_, i) => i !== idx),
                  }))
                }
                onPreview={openAttachmentPreview}
              />
            </div>
          )}

          {/* SAMPLE -> STAGING GROUND / STAGING ROOM */}
          {isSampleStagingGround && (
            <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Package size={17} />
                  Staging Room
                </h4>
              </div>

              {/* Form Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                {/* Q1: Items Received from Ready to Pick? */}
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Items Received from Ready to Pick? ({readyToPickSampleCount} pcs)
                  </label>
                  <select
                    id="select-ready-to-pick-sample-received"
                    value={stageForm.readyToPickSampleReceived || ''}
                    onChange={(e) => handleReadyToPickSampleReceivedChange(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.readyToPickSampleReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.readyToPickSampleNotReceivedCount}
                        onChange={(e) => setStageForm({ ...stageForm, readyToPickSampleNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Q2: Sample on Which Rack No.? */}
                {stageForm.readyToPickSampleReceived === 'yes' && (
                  <div className="form-field">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                      Sample on Which Rack No.?
                    </label>
                    <input
                      type="text"
                      id="input-sample-rack-no"
                      placeholder="Enter rack number (e.g. Rack A-12)"
                      value={stageForm.rackNo || ''}
                      onChange={(e) => setStageForm({ ...stageForm, rackNo: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13.5px',
                        background: '#ffffff',
                        color: '#0f172a',
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                )}
              </div>

              <StageAttachmentField
                showPrevious={true}
                previousLabel="Attachments from Coordinator (From Printing to Staging Room):"
                previousAttachments={orderApprovalData.sampleReadyToPickUpData?.attachments || []}
                showUpload={false}
                onPreview={openAttachmentPreview}
              />
            </div>
          )}

          {/* SAMPLE -> CUSTOMER APPROVAL AWAITING */}
          {isSampleCustomerApproval && (
            <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <CheckCircle size={17} />
                  Customer Approval
                </h4>
              </div>

              {/* Form Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', alignItems: 'start' }}>
                {/* Q1: Has customer approved sample? */}
                <div className="form-field">
                  <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Has Customer Approved Sample?
                  </label>
                  <select
                    id="select-customer-sample-approved"
                    value={stageForm.customerApproved || ''}
                    onChange={(e) => handleCustomerApprovedChange(e.target.value)}
                    style={{
                      width: '100%',
                      height: '42px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.customerApproved === 'no' && (
                    <div style={{ marginTop: '8px', fontSize: '12.5px', color: '#dc2626', fontWeight: 500 }}>
                      Sample not approved. Clicking &ldquo;Return to Order&rdquo; will send the order back to Sample &rarr; Order.
                    </div>
                  )}
                </div>

                {/* Q2: If Yes -> Payment Status */}
                {stageForm.customerApproved === 'yes' && (
                  <div className="form-field">
                    <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                      Payment Status
                    </label>
                    <select
                      id="select-customer-payment-status"
                      value={stageForm.paymentStatus || ''}
                      onChange={(e) => handleCustomerPaymentStatusChange(e.target.value)}
                      style={{
                        width: '100%',
                        height: '42px',
                        padding: '9px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        fontSize: '13.5px',
                        fontWeight: 500,
                        color: '#0f172a',
                        cursor: 'pointer',
                        outline: 'none',
                        boxSizing: 'border-box',
                      }}
                    >
                      <option value="">Select Payment Status...</option>
                      <option value="fully_received">Fully Received</option>
                      <option value="partial_received">Partial Received</option>
                      <option value="not_received">Not Received</option>
                    </select>
                  </div>
                )}
              </div>

              {/* If Yes and paymentStatus selected: show payment & quantity fields */}
              {stageForm.customerApproved === 'yes' && stageForm.paymentStatus && (
                <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', alignItems: 'start' }}>
                    {stageForm.paymentStatus === 'partial_received' && (
                      <div className="form-field">
                        <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#0369a1', marginBottom: '6px' }}>
                          Partial Quantity to Produce (pcs) *
                        </label>
                        <input
                          type="number"
                          min="1"
                          max={orderApprovalData.totalQuantity || 9999}
                          placeholder={`Enter pcs for partial batch (Total: ${orderApprovalData.totalQuantity || 100})...`}
                          value={stageForm.partialQuantity}
                          onChange={(e) => setStageForm({ ...stageForm, partialQuantity: e.target.value })}
                          style={{
                            width: '100%',
                            height: '42px',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1.5px solid #0284c7',
                            fontSize: '13.5px',
                            fontWeight: 600,
                            background: '#f0f9ff',
                            color: '#0c4a6e',
                            boxSizing: 'border-box',
                          }}
                        />
                        <span style={{ fontSize: '11.5px', color: '#0284c7', marginTop: '4px', display: 'block' }}>
                          Stock Room &amp; Production Room will prepare this exact piece count for this partial run.
                        </span>
                      </div>
                    )}

                    <div className="form-field">
                      <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                        {stageForm.paymentStatus === 'partial_received' ? 'Partial Amount Received (₹)' : 'Full Amount Received (₹)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Enter amount received..."
                        value={stageForm.amountReceived}
                        onChange={(e) => handleCustomerAmountReceivedChange(e.target.value)}
                        readOnly={stageForm.paymentStatus === 'not_received'}
                        style={{
                          width: '100%',
                          height: '42px',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13.5px',
                          background: stageForm.paymentStatus === 'not_received' ? '#f8fafc' : '#ffffff',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>

                    <div className="form-field">
                      <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                        Balance Remaining (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Balance remaining..."
                        value={stageForm.balanceRemaining}
                        onChange={(e) => setStageForm({ ...stageForm, balanceRemaining: e.target.value })}
                        style={{
                          width: '100%',
                          height: '42px',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '13.5px',
                          background: stageForm.paymentStatus === 'fully_received' ? '#f8fafc' : '#ffffff',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>

                    {stageForm.paymentStatus !== 'not_received' && (
                      <>
                        <div className="form-field">
                          <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                            Payment Mode *
                          </label>
                          <select
                            value={stageForm.paymentMode || 'Bank Transfer'}
                            onChange={(e) => setStageForm({ ...stageForm, paymentMode: e.target.value })}
                            style={{
                              width: '100%',
                              height: '42px',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              fontSize: '13.5px',
                              fontWeight: 500,
                              color: '#0f172a',
                              cursor: 'pointer',
                              outline: 'none',
                              boxSizing: 'border-box',
                            }}
                          >
                            <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                            <option value="UPI">UPI / Digital Payment</option>
                            <option value="Cash">Cash</option>
                            <option value="Cheque">Cheque</option>
                          </select>
                        </div>

                        <div className="form-field">
                          <label style={{ display: 'flex', alignItems: 'center', minHeight: '20px', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                            Invoice Number
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. INV-001"
                            value={stageForm.paymentReferenceId || ''}
                            onChange={(e) => setStageForm({ ...stageForm, paymentReferenceId: e.target.value })}
                            style={{
                              width: '100%',
                              height: '42px',
                              padding: '9px 12px',
                              borderRadius: '8px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13.5px',
                              background: '#ffffff',
                              color: '#0f172a',
                              boxSizing: 'border-box',
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {stageForm.paymentStatus === 'not_received' && (
                    <div style={{ padding: '12px 14px', background: '#fef2f2', borderRadius: '8px', border: '1px solid #fecaca', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <AlertCircle size={16} color="#dc2626" />
                      <span style={{ fontSize: '13px', color: '#991b1b', fontWeight: 500 }}>
                        Payment marked as Not Received. Order will remain On Hold in Customer Approval Awaiting until payment is confirmed.
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* PARTIAL -> PRINTING */}
          {isPartialPrinting && (() => {
            const allocatedStockItems = Array.isArray(orderApprovalData.stockTaskData?.itemsStockData)
              ? orderApprovalData.stockTaskData.itemsStockData
              : [];
            const partialTargetQty = Number(orderApprovalData.customerApprovalData?.partialQuantity) ||
              Number(orderApprovalData.stockTaskData?.batchQuantity) ||
              Number(orderApprovalData.productionTaskData?.batchQuantity) ||
              50;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Partial Printing Execution Metrics</span>
                    <span style={{ fontSize: '12.5px', color: '#15803d', background: '#dcfce7', padding: '3px 10px', borderRadius: '5px', border: '1px solid #86efac', fontWeight: 600 }}>
                      Target: {stageForm.partialPrintedCount || partialTargetQty} pcs
                    </span>
                  </div>

                  {/* Garments Allocated for this Partial Run */}
                  <div style={{ marginBottom: '16px', background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', padding: '12px 14px' }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      Garments Allocated for this Partial Run ({partialTargetQty} pcs total):
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {itemsList.map((it, idx) => {
                        const stockAlloc = allocatedStockItems.find(
                          (item, i) => (item.id && (item.id === it.id || item.id === it._id)) || i === idx
                        ) || allocatedStockItems[idx];
                        const fullQty = Number(it.quantity) || 0;
                        const partialDeduction = stockAlloc?.sampleDeduction !== undefined
                          ? Number(stockAlloc.sampleDeduction)
                          : (orderApprovalData.customerApprovalData?.partialQuantity ? (idx === 0 ? Number(orderApprovalData.customerApprovalData.partialQuantity) : 0) : 0);
                        const qty = Math.min(fullQty, partialDeduction);
                        const isPrinting = qty > 0;

                        return (
                          <div
                            key={idx}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 12px',
                              borderRadius: '6px',
                              background: isPrinting ? '#f0fdf4' : '#f8fafc',
                              border: `1px solid ${isPrinting ? '#bbf7d0' : '#e2e8f0'}`,
                              fontSize: '13px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontWeight: 700, color: isPrinting ? '#15803d' : '#64748b' }}>Item #{idx + 1}:</span>
                              <span style={{ fontWeight: 600, color: '#1e293b' }}>{it.item || 'Apparel Item'}</span>
                              <span style={{ color: '#64748b' }}>({it.fabric || '-'}, Size: {it.size || '-'}, Color: {it.color || '-'})</span>
                              <span style={{ fontSize: '12px', color: '#475569', background: '#f1f5f9', padding: '1px 6px', borderRadius: '4px' }}>{formatPrintingType(it.printingType)}</span>
                            </div>
                            <div>
                              {isPrinting ? (
                                <span style={{ fontWeight: 700, color: '#15803d' }}>✓ {qty} pcs to print</span>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '12px' }}>0 pcs (In Complete Stage)</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Pieces Printed in Partial Run
                      </label>
                      <input
                        type="number"
                        value={stageForm.partialPrintedCount}
                        onChange={(e) => setStageForm({ ...stageForm, partialPrintedCount: e.target.value })}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Partial Run Status
                      </label>
                      <select
                        value={stageForm.partialPrintingStatus}
                        onChange={(e) => setStageForm({ ...stageForm, partialPrintingStatus: e.target.value })}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                      >
                        <option value="Complete">Complete (Ready for Quality Check)</option>
                        <option value="Work in Progress">Work in Progress</option>
                        <option value="On Hold">On Hold</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* PARTIAL -> QUALITY CHECK */}
          {isPartialQualityCheck && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Partial Printing
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Pieces Printed: <strong>{orderApprovalData.partialPrintingData?.printedCount || 80} pcs</strong></div>
                  <div>Printing Status: <strong style={{ color: '#059669' }}>{orderApprovalData.partialPrintingData?.printingStatus || 'Complete'}</strong></div>
                  <div>Customer Sample Sign-Off: <strong style={{ color: '#059669' }}>✓ Approved</strong></div>
                </div>
                {orderApprovalData.partialPrintingData?.note && (
                  <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '6px' }}>
                    <strong>Printing Remarks:</strong> &ldquo;{orderApprovalData.partialPrintingData.note}&rdquo;
                  </div>
                )}
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Quality Check Inspection Standards
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialQcStitchingVerified !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialQcStitchingVerified: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Stitching, hemming, and seam strength verified</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialQcPrintCuringVerified !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialQcPrintCuringVerified: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Print curing and logo alignment verified against approved sample</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialQcColorConsistencyVerified !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialQcColorConsistencyVerified: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Color consistency and fabric integrity verified</span>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginTop: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Passed Units (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.partialQcPassedCount}
                      onChange={(e) => setStageForm({ ...stageForm, partialQcPassedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Rejected / Repair Units (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.partialQcRejectedCount}
                      onChange={(e) => setStageForm({ ...stageForm, partialQcRejectedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PARTIAL -> PACKAGING */}
          {isPartialPackaging && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Quality Check
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>QC Passed Units: <strong style={{ color: '#059669' }}>{orderApprovalData.partialQualityCheckData?.passedCount || 80} pcs</strong></div>
                  <div>QC Rejection Count: <strong>{orderApprovalData.partialQualityCheckData?.rejectedCount || 0} pcs</strong></div>
                  <div>Inspection Status: <strong style={{ color: '#059669' }}>✓ Quality Passed</strong></div>
                </div>
                {orderApprovalData.partialQualityCheckData?.note && (
                  <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '6px' }}>
                    <strong>QC Remarks:</strong> &ldquo;{orderApprovalData.partialQualityCheckData.note}&rdquo;
                  </div>
                )}
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Packaging &amp; Labeling Execution
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialPackagingPolybagsVerified !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialPackagingPolybagsVerified: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Garments individually folded into sealed polybags with moisture silica</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialPackagingBarcodesAffixed !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialPackagingBarcodesAffixed: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Carton labels and size-breakdown barcodes affixed</span>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginTop: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Total Units Packed (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.partialPackedCount}
                      onChange={(e) => setStageForm({ ...stageForm, partialPackedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Cartons / Boxes Count
                    </label>
                    <input
                      type="number"
                      value={stageForm.partialCartonCount}
                      onChange={(e) => setStageForm({ ...stageForm, partialCartonCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PARTIAL -> STAGING ROOM */}
          {isPartialStagingRoom && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Packaging
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Packed Units: <strong>{orderApprovalData.partialPackagingData?.packedCount || 80} pcs</strong></div>
                  <div>Cartons Packed: <strong>{orderApprovalData.partialPackagingData?.cartonCount || 2} boxes</strong></div>
                  <div>QC Certification: <strong style={{ color: '#059669' }}>✓ Verified Passed</strong></div>
                </div>
                {orderApprovalData.partialPackagingData?.note && (
                  <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '6px' }}>
                    <strong>Packaging Remarks:</strong> &ldquo;{orderApprovalData.partialPackagingData.note}&rdquo;
                  </div>
                )}
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Partial Staging Room Verification
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialStagingBayStaged !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialStagingBayStaged: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Cartons staged in designated Partial Dispatch Bay</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.partialStagingCartonCountMatched !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, partialStagingCartonCountMatched: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Physical carton count matches packaging delivery manifest</span>
                  </label>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Staging Rack / Bay Identifier <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rack P-04 or Bay 1-A"
                    value={stageForm.partialStagingRack}
                    onChange={(e) => setStageForm({ ...stageForm, partialStagingRack: e.target.value })}
                    style={{
                      width: '100%',
                      maxWidth: '320px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: !stageForm.partialStagingRack?.trim() ? '1.5px solid #f87171' : '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      boxSizing: 'border-box',
                      background: !stageForm.partialStagingRack?.trim() ? '#fffaf0' : '#ffffff',
                    }}
                  />
                  {!stageForm.partialStagingRack?.trim() && (
                    <p style={{ margin: '5px 0 0', fontSize: '12px', color: '#dc2626' }}>
                      * Please enter the staging rack or bay identifier to enable submit.
                    </p>
                  )}
                </div>
              </div>

              <StageAttachmentField
                showPrevious={true}
                previousLabel="Attachments from Coordinator (From Packaging to Staging Room):"
                previousAttachments={orderApprovalData.partialReadyToPickUpData?.attachments || []}
                showUpload={false}
                onPreview={openAttachmentPreview}
              />
            </div>
          )}

          {/* PARTIAL -> PAYMENT CONFIRMATION */}
          {isPartialPaymentConfirmation && (() => {
            const totalOrderQty = Number(orderApprovalData?.totalQuantity) || (Array.isArray(items) && items.reduce((s, it) => s + (Number(it.quantity) || 0), 0)) || 100;
            const partialBatchQty = Number(orderApprovalData?.customerApprovalData?.partialQuantity) ||
              Number(orderApprovalData?.stockTaskData?.batchQuantity) ||
              Number(orderApprovalData?.productionTaskData?.batchQuantity) ||
              Math.floor(totalOrderQty / 2);
            const remainingBatchQty = Math.max(0, totalOrderQty - partialBatchQty);
            const totalOrderAmount = Number(orderApprovalData?.netAmount || orderApprovalData?.totalAmount || 0);
            const advanceOrPartialReceived = Number(orderApprovalData?.customerApprovalData?.amountReceived) ||
              Number(orderApprovalData?.customerApprovalData?.amountPaid) ||
              Number(orderApprovalData?.advanceAmount) || 0;
            const balanceDue = Math.max(0, totalOrderAmount - advanceOrPartialReceived);

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* 1. Partial Batch Stock & Financial Summary */}
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={16} color="#059669" /> Cumulative Partial Production &amp; Stock Summary
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', fontSize: '13px', color: '#334155' }}>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Total Order Quantity</span>
                      <strong style={{ fontSize: '15px', color: '#0f172a' }}>{totalOrderQty} pcs</strong>
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Partial Batch (Prepared)</span>
                      <strong style={{ fontSize: '15px', color: '#2563eb' }}>{partialBatchQty} pcs</strong>
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Remaining for Complete</span>
                      <strong style={{ fontSize: '15px', color: '#7c3aed' }}>{remainingBatchQty} pcs</strong>
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Total Order Net Value</span>
                      <strong style={{ fontSize: '15px', color: '#059669' }}>₹{totalOrderAmount.toLocaleString()}</strong>
                      {orderApprovalData?.gst > 0 && orderApprovalData?.totalAmount && Number(orderApprovalData.totalAmount) !== totalOrderAmount && (
                        <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Base: ₹{Number(orderApprovalData.totalAmount).toLocaleString()} + {orderApprovalData.gst}% GST</span>
                      )}
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Advance / Partial Received</span>
                      <strong style={{ fontSize: '15px', color: '#059669' }}>₹{advanceOrPartialReceived.toLocaleString()}</strong>
                    </div>
                    <div style={{ background: '#ffffff', padding: '10px 12px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block', fontWeight: 600, textTransform: 'uppercase' }}>Balance Due</span>
                      <strong style={{ fontSize: '15px', color: balanceDue > 0 ? '#dc2626' : '#059669' }}>₹{balanceDue.toLocaleString()}</strong>
                    </div>
                  </div>
                </div>

                {/* 2. Full Payment Question & Clearance */}
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '12px' }}>
                    Payment Clearance &amp; Next Stage Advancement
                  </div>

                  {/* Radio Question: Paid Fully? */}
                  <div style={{ marginBottom: '16px', background: '#ffffff', padding: '12px 14px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '8px' }}>
                      Has Customer Cleared Full Payment? <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>
                        <input
                          type="radio"
                          name="partialPaidFully"
                          value="yes"
                          checked={stageForm.partialPaidFully !== 'no'}
                          onChange={() => setStageForm((prev) => ({ ...prev, partialPaidFully: 'yes' }))}
                          style={{ accentColor: '#2563eb', cursor: 'pointer', width: '16px', height: '16px' }}
                        />
                        <span>Yes (Paid Fully)</span>
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '13.5px', fontWeight: 600, color: '#1e293b' }}>
                        <input
                          type="radio"
                          name="partialPaidFully"
                          value="no"
                          checked={stageForm.partialPaidFully === 'no'}
                          onChange={() => setStageForm((prev) => ({ ...prev, partialPaidFully: 'no' }))}
                          style={{ accentColor: '#ef4444', cursor: 'pointer', width: '16px', height: '16px' }}
                        />
                        <span>No (Not Paid Fully)</span>
                      </label>
                    </div>

                    {stageForm.partialPaidFully === 'no' && (
                      <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '6px', background: '#fef2f2', border: '1px solid #fecaca', color: '#dc2626', fontSize: '13px', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <AlertCircle size={16} />
                        <span>Customer has not paid fully. <strong>Submit is disabled</strong>. Only <strong>Save</strong> and <strong>Refer Back</strong> are clickable until full payment is confirmed.</span>
                      </div>
                    )}
                  </div>

                  {/* Payment Details (Enabled when Yes) */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', opacity: stageForm.partialPaidFully === 'no' ? 0.6 : 1 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Invoice / Receipt Number <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. INV-ORD00029-P1 or REC-001"
                        value={stageForm.partialInvoiceNo}
                        onChange={(e) => setStageForm({ ...stageForm, partialInvoiceNo: e.target.value })}
                        disabled={stageForm.partialPaidFully === 'no'}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: (!stageForm.partialInvoiceNo?.trim() && stageForm.partialPaidFully !== 'no') ? '1.5px solid #f87171' : '1px solid #cbd5e1',
                          fontSize: '13.5px',
                          boxSizing: 'border-box',
                          background: (!stageForm.partialInvoiceNo?.trim() && stageForm.partialPaidFully !== 'no') ? '#fffaf0' : '#ffffff',
                        }}
                      />
                      {(!stageForm.partialInvoiceNo?.trim() && stageForm.partialPaidFully !== 'no') && (
                        <p style={{ margin: '5px 0 0', fontSize: '12px', color: '#dc2626' }}>
                          * Please enter the invoice or receipt number to enable submit.
                        </p>
                      )}
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Payment Mode
                      </label>
                      <select
                        value={stageForm.partialPaymentMode}
                        onChange={(e) => setStageForm({ ...stageForm, partialPaymentMode: e.target.value })}
                        disabled={stageForm.partialPaidFully === 'no'}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                      >
                        <option value="Bank Transfer">Bank Transfer (NEFT/RTGS)</option>
                        <option value="UPI">UPI / Digital Payment</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Remaining / Cleared Amount (₹)
                      </label>
                      <input
                        type="number"
                        value={stageForm.partialAmountReceived}
                        onChange={(e) => setStageForm({ ...stageForm, partialAmountReceived: e.target.value })}
                        disabled={stageForm.partialPaidFully === 'no'}
                        style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>

                  {stageForm.partialPaidFully !== 'no' && (
                    <div style={{ marginTop: '14px', padding: '10px 14px', background: '#ffffff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#059669' }}>
                        ✓ Customer has paid fully. On submitting payment confirmation, this order will advance to <strong>COMPLETE Stage</strong>. New tasks will be assigned to Stock Room Manager and Production Lead for the remaining <strong>{remainingBatchQty} pcs</strong>.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* COMPLETE -> PRINTING */}
          {isCompletePrinting && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Complete Bulk Printing Metrics
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Bulk Run Printed Quantity (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.completePrintedCount}
                      onChange={(e) => setStageForm({ ...stageForm, completePrintedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Bulk Printing Status
                    </label>
                    <select
                      value={stageForm.completePrintingStatus}
                      onChange={(e) => setStageForm({ ...stageForm, completePrintingStatus: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    >
                      <option value="Complete">Complete (Ready for QC)</option>
                      <option value="Work in Progress">Work in Progress</option>
                      <option value="On Hold">On Hold</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETE -> QUALITY CHECK */}
          {isCompleteQualityCheck && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Complete Printing
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Bulk Pieces Printed: <strong>{orderApprovalData.completePrintingData?.printedCount || Math.max(0, (Number(orderApprovalData.totalQuantity) || 100) - (Number(orderApprovalData.customerApprovalData?.partialQuantity) || (orderApprovalData.partialPrintingData ? 50 : 0))) || 50} pcs</strong></div>
                  <div>Printing Status: <strong style={{ color: '#059669' }}>{orderApprovalData.completePrintingData?.printingStatus || 'Complete'}</strong></div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Final Bulk QC Standards
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.completeQcAuditCompleted !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, completeQcAuditCompleted: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>100% final batch quality audit completed</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.completeQcZeroDefectSignoff !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, completeQcZeroDefectSignoff: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Zero-defect sign-off issued for bulk shipment</span>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginTop: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Passed Units (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.completeQcPassedCount}
                      onChange={(e) => setStageForm({ ...stageForm, completeQcPassedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Rejection Units (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.completeQcRejectedCount}
                      onChange={(e) => setStageForm({ ...stageForm, completeQcRejectedCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETE -> PACKAGING */}
          {isCompletePackaging && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Final QC
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Final QC Passed: <strong style={{ color: '#059669' }}>{orderApprovalData.completeQualityCheckData?.passedCount || Math.max(0, (Number(orderApprovalData.totalQuantity) || 100) - (Number(orderApprovalData.customerApprovalData?.partialQuantity) || (orderApprovalData.partialPrintingData ? 50 : 0))) || 50} pcs</strong></div>
                  <div>Final Rejection: <strong>{orderApprovalData.completeQualityCheckData?.rejectedCount || 0} pcs</strong></div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Final Bulk Packaging Metrics
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', marginTop: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Total Units Packed (pcs)
                    </label>
                    <input
                      type="number"
                      value={stageForm.completeUnitsPacked}
                      onChange={(e) => setStageForm({ ...stageForm, completeUnitsPacked: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Master Cartons Count (boxes)
                    </label>
                    <input
                      type="number"
                      value={stageForm.completeMasterCartonsCount}
                      onChange={(e) => setStageForm({ ...stageForm, completeMasterCartonsCount: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETE -> STAGING ROOM */}
          {isCompleteStagingRoom && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Packaging &amp; Coordinator Pickup
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Total Packed Units: <strong>{orderApprovalData.completePackagingData?.totalUnitsPacked || Math.max(0, (Number(orderApprovalData.totalQuantity) || 100) - (Number(orderApprovalData.customerApprovalData?.partialQuantity) || (orderApprovalData.partialPrintingData ? 50 : 0))) || 50} pcs</strong></div>
                  <div>Master Cartons Packed: <strong>{orderApprovalData.completePackagingData?.masterCartonsCount || 4} cartons</strong></div>
                  <div>QC Certification: <strong style={{ color: '#059669' }}>✓ Verified Passed</strong></div>
                </div>
                {orderApprovalData.completePackagingData?.note && (
                  <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '6px' }}>
                    <strong>Packaging Remarks:</strong> &ldquo;{orderApprovalData.completePackagingData.note}&rdquo;
                  </div>
                )}
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Complete Staging Room Verification
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.completeStagingBayStaged !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, completeStagingBayStaged: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Master cartons staged in designated Complete Dispatch Bay</span>
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#334155' }}>
                    <input
                      type="checkbox"
                      checked={stageForm.completeStagingCartonCountMatched !== false}
                      onChange={(e) => setStageForm((prev) => ({ ...prev, completeStagingCartonCountMatched: e.target.checked }))}
                      style={{ accentColor: '#2563eb', transform: 'scale(1.2)', cursor: 'pointer' }}
                    />
                    <span>Physical carton count matches packaging manifest for Ready to Deliver</span>
                  </label>
                </div>

                <div style={{ marginTop: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                    Staging Rack / Bay Identifier <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Rack C-01 or Bay 2-B"
                    value={stageForm.completeStagingRack}
                    onChange={(e) => setStageForm({ ...stageForm, completeStagingRack: e.target.value })}
                    style={{
                      width: '100%',
                      maxWidth: '320px',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: !stageForm.completeStagingRack?.trim() ? '1.5px solid #f87171' : '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      boxSizing: 'border-box',
                      background: !stageForm.completeStagingRack?.trim() ? '#fffaf0' : '#ffffff',
                    }}
                  />
                  {!stageForm.completeStagingRack?.trim() && (
                    <p style={{ margin: '5px 0 0', fontSize: '12px', color: '#dc2626' }}>
                      * Please enter the staging rack or bay identifier to enable submit.
                    </p>
                  )}
                </div>
              </div>

              <StageAttachmentField
                showPrevious={true}
                previousLabel="Attachments from Coordinator (From Packaging to Staging Room):"
                previousAttachments={orderApprovalData.completeReadyToPickUpData?.attachments || []}
                showUpload={false}
                onPreview={openAttachmentPreview}
              />
            </div>
          )}

          {/* EMBROIDERY -> PENDING DISPATCH */}
          {isEmbroideryPendingDispatch && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Verified Data from Embroidery Staging Room &amp; Coordinator
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', fontSize: '13px', color: '#334155' }}>
                  <div>Sample / Stock Received Correct: <strong style={{ color: orderApprovalData.stockTaskData?.stagingSampleCorrect === 'no' ? '#dc2626' : '#059669' }}>{orderApprovalData.stockTaskData?.stagingSampleCorrect === 'no' ? 'No' : 'Yes'}</strong></div>
                  <div>Allocated Quantity: <strong>{stockSampleCount} pcs</strong></div>
                  <div>Approved By: <strong>{orderApprovalData.stockApproval?.author || 'Elena Rostova'}</strong></div>
                  <div>Handover By: <strong>{orderApprovalData.stockHandoverBy || 'Coordinator'}</strong></div>
                </div>
                {(orderApprovalData.stockTaskData?.note || orderApprovalData.stockApproval?.note) && (
                  <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
                    <strong>Staging Room Remarks:</strong> &ldquo;{orderApprovalData.stockTaskData?.note || orderApprovalData.stockApproval?.note}&rdquo;
                  </div>
                )}
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                    Reason for Pending? <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      id="btn-emb-pending-yes"
                      onClick={() =>
                        setStageForm((prev) => ({
                          ...prev,
                          embroideryPendingReasonFlag: 'yes',
                          stageStatus: 'On Hold',
                        }))
                      }
                      style={{
                        padding: '8px 22px',
                        borderRadius: '8px',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        border: stageForm.embroideryPendingReasonFlag === 'yes' ? '2px solid #dc2626' : '1px solid #cbd5e1',
                        background: stageForm.embroideryPendingReasonFlag === 'yes' ? '#fef2f2' : '#ffffff',
                        color: stageForm.embroideryPendingReasonFlag === 'yes' ? '#dc2626' : '#0f172a',
                        cursor: 'pointer',
                      }}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      id="btn-emb-pending-no"
                      onClick={() =>
                        setStageForm((prev) => ({
                          ...prev,
                          embroideryPendingReasonFlag: 'no',
                          stageStatus: 'Complete',
                        }))
                      }
                      style={{
                        padding: '8px 22px',
                        borderRadius: '8px',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        border: stageForm.embroideryPendingReasonFlag === 'no' ? '2px solid #059669' : '1px solid #cbd5e1',
                        background: stageForm.embroideryPendingReasonFlag === 'no' ? '#ecfdf5' : '#ffffff',
                        color: stageForm.embroideryPendingReasonFlag === 'no' ? '#059669' : '#0f172a',
                        cursor: 'pointer',
                      }}
                    >
                      No
                    </button>
                  </div>
                </div>

                {stageForm.embroideryPendingReasonFlag === 'yes' && (
                  <div style={{ marginTop: '14px' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Reason / Description for Pending <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <textarea
                      id="textarea-emb-pending-reason"
                      rows={3}
                      placeholder="Describe why the dispatch is pending..."
                      value={stageForm.embroideryPendingReasonDesc || ''}
                      onChange={(e) => setStageForm({ ...stageForm, embroideryPendingReasonDesc: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13.5px',
                        color: '#0f172a',
                        background: '#ffffff',
                        resize: 'vertical',
                        boxSizing: 'border-box',
                      }}
                    />
                    <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#b45309', fontWeight: 600 }}>
                      Reason for Pending is Yes — you can Save this order, Submit is disabled until set to No.
                    </p>
                  </div>
                )}

                <StageAttachmentField
                  showPrevious={true}
                  previousLabel="Attachments from Embroidery Staging Room:"
                  previousAttachments={getStageAttachmentList(
                    orderApprovalData.stockTaskData,
                    getBatchKey(orderApprovalData),
                    'stagingRoom'
                  )}
                  showUpload={true}
                  attachments={stageForm.embroideryPendingDispatchAttachments || []}
                  uploadLabel="Pending Dispatch Attachments (Optional):"
                  inputId="embPendingDispatchUploadInput"
                  onAddFiles={(files) =>
                    setStageForm((prev) => ({
                      ...prev,
                      embroideryPendingDispatchAttachments: [...(prev.embroideryPendingDispatchAttachments || []), ...files],
                    }))
                  }
                  onRemoveFile={(idx) =>
                    setStageForm((prev) => ({
                      ...prev,
                      embroideryPendingDispatchAttachments: (prev.embroideryPendingDispatchAttachments || []).filter((_, i) => i !== idx),
                    }))
                  }
                  onPreview={openAttachmentPreview}
                />
              </div>
            </div>
          )}

          {/* EMBROIDERY -> STOCK DISPATCH */}
          {isEmbroideryStockDispatch && (() => {
            const maxEmbOrderQty =
              Number(orderApprovalData.totalQuantity) ||
              (Array.isArray(orderApprovalData.items)
                ? orderApprovalData.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0)
                : 0) ||
              0;
            const qtyDispVal = stageForm.embroideryStockQuantityDispatched;
            const isQtyExceeded = maxEmbOrderQty > 0 && qtyDispVal !== '' && Number(qtyDispVal) > maxEmbOrderQty;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={16} color="#059669" /> Verified Data from Pending Dispatch
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', fontSize: '13px', color: '#334155' }}>
                    <div>Pending Reason: <strong style={{ color: '#059669' }}>No (Cleared for Dispatch)</strong></div>
                    <div>Total Order Quantity: <strong>{maxEmbOrderQty || stockSampleCount} pcs</strong></div>
                    <div>Stock Allocated: <strong>{stockSampleCount} pcs</strong></div>
                  </div>
                  {orderApprovalData.embroideryPendingDispatchData?.note && (
                    <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
                      <strong>Pending Dispatch Remarks:</strong> &ldquo;{orderApprovalData.embroideryPendingDispatchData.note}&rdquo;
                    </div>
                  )}
                </div>

                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                    <div className="form-field">
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Mode of Delivery <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <select
                        id="select-embroidery-mode-of-delivery"
                        value={stageForm.embroideryStockModeOfDelivery || ''}
                        onChange={(e) => setStageForm({ ...stageForm, embroideryStockModeOfDelivery: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          fontWeight: 500,
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      >
                        <option value="">Select mode...</option>
                        <option value="cash on delivery">Cash on Delivery</option>
                        <option value="transportation">Transportation</option>
                        <option value="courier">Courier</option>
                        <option value="self pick up">Self Pick up</option>
                      </select>
                    </div>

                    <div className="form-field">
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Quantity Dispatched {maxEmbOrderQty > 0 ? `(Max: ${maxEmbOrderQty} pcs)` : ''} <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        id="input-embroidery-qty-dispatched"
                        type="number"
                        min="1"
                        max={maxEmbOrderQty > 0 ? maxEmbOrderQty : undefined}
                        placeholder="Enter dispatched quantity..."
                        value={stageForm.embroideryStockQuantityDispatched}
                        onChange={(e) => setStageForm({ ...stageForm, embroideryStockQuantityDispatched: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: isQtyExceeded ? '1.5px solid #dc2626' : '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                      {isQtyExceeded && (
                        <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>
                          Cannot exceed total order quantity ({maxEmbOrderQty} pcs).
                        </p>
                      )}
                    </div>

                    <div className="form-field">
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Date of Dispatch <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        id="input-embroidery-dispatch-date"
                        type="date"
                        value={stageForm.embroideryStockDispatchDate || ''}
                        onChange={(e) => setStageForm({ ...stageForm, embroideryStockDispatchDate: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>

                  <StageAttachmentField
                    showPrevious={true}
                    previousLabel="Attachments from Pending Dispatch:"
                    previousAttachments={orderApprovalData.embroideryPendingDispatchData?.attachments || []}
                    showUpload={true}
                    attachments={stageForm.embroideryStockDispatchAttachments || []}
                    uploadLabel="Stock Dispatch Attachments (Optional):"
                    inputId="embStockDispatchUploadInput"
                    onAddFiles={(files) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryStockDispatchAttachments: [...(prev.embroideryStockDispatchAttachments || []), ...files],
                      }))
                    }
                    onRemoveFile={(idx) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryStockDispatchAttachments: (prev.embroideryStockDispatchAttachments || []).filter((_, i) => i !== idx),
                      }))
                    }
                    onPreview={openAttachmentPreview}
                  />
                </div>
              </div>
            );
          })()}

          {/* EMBROIDERY -> VENDOR RECEIVED */}
          {isEmbroideryVendorReceived && (() => {
            const dispatchedQty =
              Number(orderApprovalData.embroideryStockDispatchData?.quantityDispatched) ||
              stockSampleCount ||
              Number(orderApprovalData.totalQuantity) ||
              0;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={16} color="#059669" /> Verified Data from Stock Dispatch
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                    <div>Mode of Delivery: <strong style={{ textTransform: 'capitalize' }}>{orderApprovalData.embroideryStockDispatchData?.modeOfDelivery || '-'}</strong></div>
                    <div>Quantity Dispatched: <strong>{dispatchedQty} pcs</strong></div>
                    <div>Date of Dispatch: <strong>{orderApprovalData.embroideryStockDispatchData?.dispatchDate || '-'}</strong></div>
                  </div>
                  {orderApprovalData.embroideryStockDispatchData?.note && (
                    <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
                      <strong>Stock Dispatch Remarks:</strong> &ldquo;{orderApprovalData.embroideryStockDispatchData.note}&rdquo;
                    </div>
                  )}
                </div>

                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div className="form-field">
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '8px' }}>
                      {dispatchedQty} numbers of quantity received? <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        id="btn-emb-vendor-received-yes"
                        onClick={() =>
                          setStageForm((prev) => ({
                            ...prev,
                            embroideryVendorReceived: 'yes',
                            stageStatus: 'Complete',
                          }))
                        }
                        style={{
                          padding: '8px 22px',
                          borderRadius: '8px',
                          fontSize: '13.5px',
                          fontWeight: 600,
                          border: stageForm.embroideryVendorReceived === 'yes' ? '2px solid #059669' : '1px solid #cbd5e1',
                          background: stageForm.embroideryVendorReceived === 'yes' ? '#ecfdf5' : '#ffffff',
                          color: stageForm.embroideryVendorReceived === 'yes' ? '#059669' : '#0f172a',
                          cursor: 'pointer',
                        }}
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        id="btn-emb-vendor-received-no"
                        onClick={() =>
                          setStageForm((prev) => ({
                            ...prev,
                            embroideryVendorReceived: 'no',
                            stageStatus: 'On Hold',
                          }))
                        }
                        style={{
                          padding: '8px 22px',
                          borderRadius: '8px',
                          fontSize: '13.5px',
                          fontWeight: 600,
                          border: stageForm.embroideryVendorReceived === 'no' ? '2px solid #dc2626' : '1px solid #cbd5e1',
                          background: stageForm.embroideryVendorReceived === 'no' ? '#fef2f2' : '#ffffff',
                          color: stageForm.embroideryVendorReceived === 'no' ? '#dc2626' : '#0f172a',
                          cursor: 'pointer',
                        }}
                      >
                        No
                      </button>
                    </div>
                    {stageForm.embroideryVendorReceived === 'no' && (
                      <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>
                        * Remarks below are mandatory when selecting No.
                      </p>
                    )}
                  </div>

                  <StageAttachmentField
                    showPrevious={true}
                    previousLabel="Attachments from Stock Dispatch:"
                    previousAttachments={orderApprovalData.embroideryStockDispatchData?.attachments || []}
                    showUpload={true}
                    attachments={stageForm.embroideryVendorReceivedAttachments || []}
                    uploadLabel="Vendor Received Attachments (Optional):"
                    inputId="embVendorReceivedUploadInput"
                    onAddFiles={(files) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryVendorReceivedAttachments: [...(prev.embroideryVendorReceivedAttachments || []), ...files],
                      }))
                    }
                    onRemoveFile={(idx) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryVendorReceivedAttachments: (prev.embroideryVendorReceivedAttachments || []).filter((_, i) => i !== idx),
                      }))
                    }
                    onPreview={openAttachmentPreview}
                  />
                </div>
              </div>
            );
          })()}

          {/* EMBROIDERY -> RECEIVED AT STAGING ROOM */}
          {isEmbroideryVendorDispatch && (() => {
            const dispatchedQty =
              Number(orderApprovalData.embroideryStockDispatchData?.quantityDispatched) ||
              stockSampleCount ||
              Number(orderApprovalData.totalQuantity) ||
              0;

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={16} color="#059669" /> Verified Data from Vendor Received
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                    <div>
                      Vendor Received Full Qty:{' '}
                      <strong style={{ color: orderApprovalData.embroideryVendorReceivedData?.received === 'no' ? '#dc2626' : '#059669' }}>
                        {orderApprovalData.embroideryVendorReceivedData?.received === 'no' ? 'No' : 'Yes'}
                      </strong>
                    </div>
                    <div>Quantity Dispatched: <strong>{dispatchedQty} pcs</strong></div>
                  </div>
                  {orderApprovalData.embroideryVendorReceivedData?.note && (
                    <div style={{ fontSize: '12.5px', color: '#334155', background: '#ffffff', padding: '8px 12px', borderRadius: '6px', border: '1px solid #e2e8f0', marginTop: '10px' }}>
                      <strong>Vendor Received Remarks:</strong> &ldquo;{orderApprovalData.embroideryVendorReceivedData.note}&rdquo;
                    </div>
                  )}
                </div>

                <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                    <div className="form-field">
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Number of Quantity Received ({dispatchedQty}) <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <select
                        id="select-embroidery-staging-qty-received"
                        value={stageForm.embroideryVendorDispatchedToStaging || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStageForm((prev) => ({
                            ...prev,
                            embroideryVendorDispatchedToStaging: val,
                            ...(val === 'yes' ? { embroideryStagingQtyNotReceived: '0' } : {}),
                            stageStatus: val === 'no' ? 'On Hold' : val === 'yes' ? 'Complete' : 'Work in Progress',
                          }));
                        }}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          fontWeight: 500,
                          color: '#0f172a',
                          cursor: 'pointer',
                          boxSizing: 'border-box',
                        }}
                      >
                        <option value="">Select...</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>

                    {stageForm.embroideryVendorDispatchedToStaging === 'no' && (
                      <div className="form-field">
                        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                          Quantity Not Received <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          id="input-embroidery-staging-qty-not-received"
                          type="number"
                          min="0"
                          value={stageForm.embroideryStagingQtyNotReceived}
                          onChange={(e) =>
                            setStageForm((prev) => ({
                              ...prev,
                              embroideryStagingQtyNotReceived: e.target.value,
                            }))
                          }
                          style={{
                            width: '100%',
                            padding: '9px 12px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            fontSize: '13.5px',
                            color: '#0f172a',
                            boxSizing: 'border-box',
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <StageAttachmentField
                    showPrevious={true}
                    previousLabel="Attachments from Vendor Received:"
                    previousAttachments={orderApprovalData.embroideryVendorReceivedData?.attachments || []}
                    showUpload={true}
                    attachments={stageForm.embroideryVendorDispatchAttachments || []}
                    uploadLabel="Received at Staging Room Attachments (Optional):"
                    inputId="embVendorDispatchUploadInput"
                    onAddFiles={(files) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryVendorDispatchAttachments: [...(prev.embroideryVendorDispatchAttachments || []), ...files],
                      }))
                    }
                    onRemoveFile={(idx) =>
                      setStageForm((prev) => ({
                        ...prev,
                        embroideryVendorDispatchAttachments: (prev.embroideryVendorDispatchAttachments || []).filter((_, i) => i !== idx),
                      }))
                    }
                    onPreview={openAttachmentPreview}
                  />
                </div>
              </div>
            );
          })()}

          {/* COMPLETE -> DELIVERY PENDING */}
          {isCompleteDeliveryPending && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Customer Delivery Destination Details
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155', marginBottom: '12px' }}>
                  <div>Client: <strong>{orderApprovalData.clientName || 'Client'}</strong> ({orderApprovalData.companyName || '-'})</div>
                  <div>Phone: <strong>{orderApprovalData.phoneNumber || '-'}</strong></div>
                  {isEmbroideryOrder ? (
                    <div>Total Quantity: <strong style={{ color: '#059669' }}>{orderApprovalData.embroideryVendorDispatchData?.qtyReceived ?? orderApprovalData.totalQuantity ?? stockSampleCount ?? 0} pcs (Embroidery)</strong></div>
                  ) : (
                    <div>Total Packed: <strong style={{ color: '#059669' }}>{orderApprovalData.completePackagingData?.totalUnitsPacked || Math.max(0, (Number(orderApprovalData.totalQuantity) || 100) - (Number(orderApprovalData.customerApprovalData?.partialQuantity) || (orderApprovalData.partialPrintingData ? 50 : 0))) || 50} pcs ({orderApprovalData.completePackagingData?.masterCartonsCount || 4} cartons)</strong></div>
                  )}
                  {orderApprovalData.completeStagingRoomData?.stagedRackNumber && (
                    <div>Staged Rack / Bay: <strong>{orderApprovalData.completeStagingRoomData.stagedRackNumber}</strong></div>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="input-complete-delivery-address"
                    style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}
                  >
                    Address
                  </label>
                  <input
                    id="input-complete-delivery-address"
                    type="text"
                    placeholder="Enter delivery address..."
                    value={stageForm.completeDeliveryAddress}
                    onChange={(e) => setStageForm({ ...stageForm, completeDeliveryAddress: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', background: '#ffffff', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Logistics &amp; Dispatch Information
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Logistics / Courier Partner
                    </label>
                    <input
                      type="text"
                      placeholder="Enter courier partner..."
                      value={stageForm.completeCourierName}
                      onChange={(e) => setStageForm({ ...stageForm, completeCourierName: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Tracking AWB Number
                    </label>
                    <input
                      type="text"
                      placeholder="Enter tracking AWB number..."
                      value={stageForm.completeTrackingNumber}
                      onChange={(e) => setStageForm({ ...stageForm, completeTrackingNumber: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Dispatch Date
                    </label>
                    <input
                      type="date"
                      value={stageForm.completeDispatchDate}
                      onChange={(e) => setStageForm({ ...stageForm, completeDispatchDate: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Driver / Courier Contact
                    </label>
                    <input
                      type="text"
                      placeholder="Enter driver / courier contact..."
                      value={stageForm.completeDriverPhone}
                      onChange={(e) => setStageForm({ ...stageForm, completeDriverPhone: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>

              {isEmbroideryOrder && (
                <StageAttachmentField
                  showPrevious={true}
                  previousLabel="Attachments from Received at Staging Room:"
                  previousAttachments={orderApprovalData.embroideryVendorDispatchData?.attachments || []}
                  showUpload={false}
                  onPreview={openAttachmentPreview}
                />
              )}
            </div>
          )}

          {/* COMPLETE -> DELIVERED */}
          {isCompleteDelivered && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> Transit &amp; Dispatch Verification
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  <div>Transporter: <strong>{orderApprovalData.completeDeliveryPendingData?.courierName || '-'}</strong></div>
                  <div>AWB Tracking: <strong>{orderApprovalData.completeDeliveryPendingData?.trackingNumber || '-'}</strong></div>
                  <div>Dispatch Date: <strong>{orderApprovalData.completeDeliveryPendingData?.dispatchDate || '-'}</strong></div>
                  <div>Client Phone: <strong>{orderApprovalData.phoneNumber || '-'}</strong></div>
                  <div>Delivery Address: <strong>{getResolvedDeliveryAddress(orderApprovalData) || '-'}</strong></div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Proof of Delivery (POD) &amp; Recipient Acknowledgment
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Delivery Date
                    </label>
                    <input
                      type="date"
                      value={stageForm.completeDeliveryDate}
                      onChange={(e) => setStageForm({ ...stageForm, completeDeliveryDate: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Received By (Person Name)
                    </label>
                    <input
                      type="text"
                      placeholder="Enter recipient name..."
                      value={stageForm.completeReceivedBy}
                      onChange={(e) => setStageForm({ ...stageForm, completeReceivedBy: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Delivery Receipt
                    </label>
                    <input
                      type="text"
                      placeholder="Enter delivery receipt..."
                      value={stageForm.completePodNumber}
                      onChange={(e) => setStageForm({ ...stageForm, completePodNumber: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETE -> CUSTOMER SUPPORT */}
          {isCompleteCustomerSupport && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle size={16} color="#059669" /> End-to-End Production &amp; Delivery Verification
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px', fontSize: '13px', color: '#334155' }}>
                  {isEmbroideryOrder ? (
                    <>
                      <div>Stock Dispatch &amp; Vendor: <strong style={{ color: '#059669' }}>✓ Completed</strong></div>
                      <div>Vendor Dispatch at Staging Room: <strong style={{ color: '#059669' }}>✓ Received</strong></div>
                      <div>Delivery: <strong style={{ color: '#059669' }}>✓ Delivered (POD: {orderApprovalData.completeDeliveredData?.podNumber || '-'})</strong></div>
                    </>
                  ) : (
                    <>
                      <div>Sample Stage: <strong style={{ color: '#059669' }}>✓ Approved by Client</strong></div>
                      <div>Partial Stage: <strong style={{ color: '#059669' }}>✓ Paid &amp; Fulfilled</strong></div>
                      <div>Bulk Delivery: <strong style={{ color: '#059669' }}>✓ Delivered (POD: {orderApprovalData.completeDeliveredData?.podNumber || '-'})</strong></div>
                    </>
                  )}
                  <div>Received By: <strong>{orderApprovalData.completeDeliveredData?.receivedBy || '-'}</strong></div>
                  <div>Delivery Address: <strong>{getResolvedDeliveryAddress(orderApprovalData) || '-'}</strong></div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '10px' }}>
                  Customer Satisfaction &amp; Order Final Sign-Off
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Customer Rating
                    </label>
                    <select
                      value={stageForm.completeClientRating}
                      onChange={(e) => setStageForm({ ...stageForm, completeClientRating: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    >
                      <option value="5">⭐⭐⭐⭐⭐ 5 Stars (Delighted)</option>
                      <option value="4">⭐⭐⭐⭐ 4 Stars (Satisfied)</option>
                      <option value="3">⭐⭐⭐ 3 Stars (Neutral)</option>
                      <option value="2">⭐⭐ 2 Stars (Needs Improvement)</option>
                      <option value="1">⭐ 1 Star (Unsatisfied)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                      Resolution &amp; Fulfillment Status
                    </label>
                    <select
                      value={stageForm.completeSupportResolution}
                      onChange={(e) => setStageForm({ ...stageForm, completeSupportResolution: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', boxSizing: 'border-box' }}
                    >
                      <option value="Delivered & Client Fully Satisfied">Delivered &amp; Client Fully Satisfied</option>
                      <option value="Follow-up Required">Follow-up Required</option>
                      <option value="Issue Resolved">Issue Resolved</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AWAITING TASK CLEARANCE */}
          {isAwaitingTaskClearance && (
            <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontWeight: 700, fontSize: '14px', color: '#1e293b', marginBottom: '6px' }}>
                Department Clearance Tasks Pending
              </div>
              <div style={{ fontSize: '13px', color: '#475569' }}>
                Stock Room and Production Lead clearances are required before proceeding to the execution workflow.
              </div>
            </div>
          )}

          {/* ASSIGNED TO DROPDOWN (Active from Printing onwards across Sample, Partial & Complete) */}
          {isFromPrintingOnwards && (
            <div style={{ marginTop: '18px', background: '#f8fafc', padding: '14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                Assigned To:
              </label>
              <select
                id="select-stage-assigned-to"
                value={stageForm.assignedTo || ''}
                onChange={(e) => setStageForm({ ...stageForm, assignedTo: e.target.value })}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  color: '#0f172a',
                  cursor: 'pointer',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              >
                <option value="">-- Unassigned (Optional) --</option>
                {employeeList.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>
          )}

          {/* COORDINATOR -> FROM PRODUCTION STAGING ROOM TO PRINTING (SAMPLE & PARTIAL HANDOVER) */}
          {isPickProduction && (currentOrderStage === 'sample' || currentOrderStage === 'partial') && (
            <div style={{ marginTop: '20px', paddingTop: '18px', borderTop: '1px solid #e2e8f0' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Logo Received? ({prodSampleCount} pcs)
                  </label>
                  <select
                    id="select-coord-logo-received"
                    value={stageForm.logoReceived || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setStageForm((prev) => ({
                        ...prev,
                        logoReceived: val,
                        stageStatus: val === 'no' ? 'On Hold' : val === 'yes' ? 'Complete' : 'Work in Progress',
                        ...(val === 'yes' ? { logoNotReceivedCount: '' } : {}),
                      }));
                    }}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '13.5px',
                      fontWeight: 500,
                      color: '#0f172a',
                      cursor: 'pointer',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                  >
                    <option value="">Select...</option>
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                  {stageForm.logoReceived === 'no' && (
                    <div style={{ marginTop: '8px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>
                        Deficit (pcs)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Enter deficit..."
                        value={stageForm.logoNotReceivedCount || ''}
                        onChange={(e) => setStageForm({ ...stageForm, logoNotReceivedCount: e.target.value })}
                        style={{
                          width: '100%',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          fontSize: '13.5px',
                          color: '#0f172a',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  )}
                </div>

                <div className="form-field">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>
                    Deliver To Destination
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`${currentOrderStage === 'partial' ? 'Partial' : 'Sample'} Printing Line (Production Printing Floor)`}
                    className="read-only-input"
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #bbf7d0',
                      background: '#f0fdf4',
                      fontSize: '13.5px',
                      fontWeight: 700,
                      color: '#15803d',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>

              <StageAttachmentField
                showPrevious={true}
                previousLabel="Attachments from Production Staging Room:"
                previousAttachments={(() => {
                  const batchKey = getBatchKey(orderApprovalData);
                  const stagingFiles = getStageAttachmentList(orderApprovalData.productionTaskData, batchKey, 'stagingRoom');
                  return stagingFiles.length > 0
                    ? stagingFiles
                    : getStageAttachmentList(orderApprovalData.productionTaskData, batchKey, 'logoCutting');
                })()}
                showUpload={true}
                attachments={stageForm.coordLogoCuttingAttachments || []}
                uploadLabel="Coordinator Handover Attachments (Optional):"
                inputId="omCoordLogoCuttingUploadInput"
                onAddFiles={(files) =>
                  setStageForm((prev) => ({
                    ...prev,
                    coordLogoCuttingAttachments: [...(prev.coordLogoCuttingAttachments || []), ...files],
                  }))
                }
                onRemoveFile={(idx) =>
                  setStageForm((prev) => ({
                    ...prev,
                    coordLogoCuttingAttachments: (prev.coordLogoCuttingAttachments || []).filter((_, i) => i !== idx),
                  }))
                }
                onPreview={openAttachmentPreview}
              />
            </div>
          )}

          {/* 4. REMARKS */}
          <div style={{ marginTop: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
              Remarks:
            </label>
            <textarea
              rows={2}
              placeholder="Enter remarks..."
              value={stageForm.note}
              onChange={(e) => setStageForm({ ...stageForm, note: e.target.value })}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13.5px',
                color: '#1e293b',
                backgroundColor: '#ffffff',
                outline: 'none',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* PRODUCTION HANDOVER ACTION BUTTON (Complete only; Sample & Partial use top bar buttons) */}
          {isPickProduction && currentOrderStage !== 'sample' && currentOrderStage !== 'partial' && (
            <div style={{ marginTop: '24px', paddingTop: '18px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => handleExecuteStageTransition('submit')}
                disabled={submittingStageAction}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#059669',
                  color: '#ffffff',
                  border: 'none',
                  padding: '12px 24px',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: submittingStageAction ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)',
                }}
              >
                <CheckCircle2 size={17} />
                <span>{submittingStageAction ? 'Processing Handover...' : 'Confirm Logo Pickup & Handover to Printing Line'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Audit Trail / History */}
        {orderApprovalData.approvalComments && orderApprovalData.approvalComments.length > 0 && (
          <div className="comment-history-list" style={{ marginTop: '20px' }}>
            <h4 className="history-title">Activity &amp; Review History</h4>
            <div className="timeline-items">
              {orderApprovalData.approvalComments.map((item, idx) => (
                <div key={idx} className="timeline-item">
                  <div className="timeline-avatar">
                    <CheckCircle size={15} color="#10b981" />
                  </div>
                  <div className="timeline-content">
                    <div className="timeline-header">
                      <strong>{item.author || 'Manager'}</strong>
                      <span className="timeline-role">({item.role || 'Reviewer'})</span>
                      <span className={`status-badge-inline ${(item.status || '').toLowerCase().replace(/\s+/g, '-')}`}>
                        {item.status || 'LOG'}
                      </span>
                      <span className="timeline-time">
                        {item.timestamp ? new Date(item.timestamp).toLocaleString() : ''}
                      </span>
                    </div>
                    {item.comment && (
                      <div className="timeline-text">{item.comment}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Filter leads table data based on stage and sub-stage
  let currentWorkflow = 'dtf';
  let currentStage = '';
  let currentSubStage = '';

  const parts = pathParts.map((p) => p.toLowerCase());
  if (parts.includes('embroidery')) {
    currentWorkflow = 'embroidery';
  } else if (parts.includes('dtf')) {
    currentWorkflow = 'dtf';
  }

  const cleanParts = parts.filter((p) => p !== 'order' && p !== 'dtf' && p !== 'embroidery');

  if (cleanParts.length >= 2) {
    currentStage = cleanParts[0];
    currentSubStage = cleanParts[1];
  } else if (cleanParts.length === 1) {
    const only = cleanParts[0];
    if (['sample', 'partial', 'complete'].includes(only)) {
      currentStage = only;
      currentSubStage = 'order';
    } else if (only === 'customer-support') {
      currentStage = 'complete';
      currentSubStage = 'customer-support';
    } else if (only === 'completed-orders') {
      currentStage = 'complete';
      currentSubStage = 'completed-orders';
    } else if (only === 'create-lead') {
      currentStage = '';
      currentSubStage = 'leads';
    } else {
      currentSubStage = only;
    }
  }

  const statusParam = (searchParams.get('status') || '').toLowerCase().trim();
  const isStagingView =
    currentSubStage === 'staging-room' ||
    currentSubStage === 'staging-ground' ||
    location.pathname.includes('/staging-room') ||
    location.pathname.includes('/staging-ground') ||
    Boolean(statusParam);

  const allStageLeads = leadsList.filter((item) => {
    // Profile orientation: each user only sees leads/orders created by or belonging to their employee profile
    const myName = (currentUser?.name || '').toLowerCase().trim();
    const myId = (currentUser?.id || '').toLowerCase().trim();
    const itemEmp = (item.employeeName || '').toLowerCase().trim();
    const itemCreatedBy = (item.createdBy || '').toLowerCase().trim();
    const itemBackup = (item.backupEmployee || '').toLowerCase().trim();

    let isOwner = false;
    if (
      isAdmin ||
      myId === 'admin' ||
      myName.startsWith('adam') ||
      isLeadManager ||
      myId === 'lead_manager' ||
      isCoordinator ||
      myId === 'coordinator' ||
      myName.startsWith('alex') ||
      isStagingView ||
      Boolean(statusParam)
    ) {
      isOwner = true;
    } else if (itemEmp && myName && (itemEmp === myName || itemEmp.includes(myName) || myName.includes(itemEmp))) {
      isOwner = true;
    } else if (
      itemBackup && (
        (myName && (itemBackup === myName || itemBackup.includes(myName) || myName.includes(itemBackup))) ||
        (myName.startsWith('divyansh') && itemBackup.startsWith('divyansh')) ||
        (myName.startsWith('karan') && itemBackup.startsWith('karan'))
      )
    ) {
      isOwner = true;
    } else if (itemCreatedBy && myId && itemCreatedBy === myId) {
      isOwner = true;
    } else if ((myName.startsWith('divyansh') || myId === 'sales') && (itemEmp.startsWith('divyansh') || itemEmp === 'sales executive' || itemCreatedBy === 'sales')) {
      isOwner = true;
    } else if ((myName.startsWith('marcus') || myId === 'production') && (itemEmp.startsWith('marcus') || itemCreatedBy === 'production')) {
      isOwner = true;
    } else if ((myName.startsWith('elena') || myId === 'stock') && (itemEmp.startsWith('elena') || itemCreatedBy === 'stock')) {
      isOwner = true;
    }

    if (!isOwner) {
      return false;
    }

    if ((isCEO || isAdmin) && selectedOverviewEmployee && selectedOverviewEmployee !== 'all') {
      const targetEmp = selectedOverviewEmployee.toLowerCase().trim();
      if (!itemEmp || !(itemEmp === targetEmp || itemEmp.includes(targetEmp) || targetEmp.includes(itemEmp))) {
        return false;
      }
    }

    if (isStagingView && statusParam && statusParam !== 'all') {
      const stage = (item.orderStage || '').toLowerCase().trim();
      const sub = (item.subStage || '').toLowerCase().trim().replace(/_/g, '-');
      const stockStage = (item.stockTaskStage || '').toLowerCase().trim().replace(/_/g, '-');

      if (item.isCompleted || stage === 'complete' || sub === 'delivered' || sub === 'customer-support') {
        return false;
      }

      const isStaging =
        sub.includes('staging') ||
        stockStage.includes('staging') ||
        stage.includes('staging') ||
        (stage === 'partial' && Boolean(item.partialStagingRoomData?.stagedRackNumber));

      if (!isStaging) return false;

      const now = new Date().getTime();
      const dStr = item.stagingEnteredAt || item.updatedAt || item.createdAt || item.date;
      const orderDate = dStr ? new Date(dStr).getTime() : now;
      const daysPassed = Math.max(0, Math.floor((now - orderDate) / (1000 * 60 * 60 * 24)));

      let itemStatus = 'normal';
      if (daysPassed > 7) {
        itemStatus = 'return';
      } else if (daysPassed > 5) {
        itemStatus = 'warning';
      }

      if (statusParam === 'return' && itemStatus !== 'return') return false;
      if (statusParam === 'warning' && itemStatus !== 'warning') return false;
      if (statusParam === 'normal' && itemStatus !== 'normal') return false;
    } else if (isStagingView) {
      const info = getLeadStageInfo(item, currentStage, currentSubStage, currentWorkflow);
      if (!info.matches) {
        if ((currentStage === 'sample' || currentStage === 'partial') && (currentSubStage === 'staging-room' || currentSubStage === 'staging-ground')) {
          return false;
        }
        const stage = (item.orderStage || '').toLowerCase().trim();
        const sub = (item.subStage || '').toLowerCase().trim().replace(/_/g, '-');
        const stockStage = (item.stockTaskStage || '').toLowerCase().trim().replace(/_/g, '-');
        const isStaging =
          sub.includes('staging') ||
          stockStage.includes('staging') ||
          stage.includes('staging') ||
          (stage === 'partial' && Boolean(item.partialStagingRoomData?.stagedRackNumber));
        if (!isStaging || item.isCompleted || stage === 'complete' || sub === 'delivered' || sub === 'customer-support') {
          return false;
        }
      }
    } else {
      const info = getLeadStageInfo(item, currentStage, currentSubStage, currentWorkflow);
      if (!info.matches) return false;
    }

    if (tableSearch.trim()) {
      const term = tableSearch.toLowerCase().trim();
      const oid = (item.orderId || (item._id ? `ORD-${String(item._id).slice(-5)}` : '')).toLowerCase();
      const comp = (item.companyName || '').toLowerCase();
      const client = (item.clientName || '').toLowerCase();
      const emp = (item.employeeName || '').toLowerCase();
      const backup = (item.backupEmployee || '').toLowerCase();
      const phone = (item.phoneNumber || '').toLowerCase();
      if (!oid.includes(term) && !comp.includes(term) && !client.includes(term) && !emp.includes(term) && !backup.includes(term) && !phone.includes(term)) {
        return false;
      }
    }

    return true;
  });

  const isCoordTotalListView = (currentStage === 'sample' || currentStage === 'partial') && currentSubStage === 'coord-total';

  const parseOrderSeriesNum = (item) => {
    const raw = String(item?.orderId || '').trim().toUpperCase();
    const match = raw.match(/^ORD-?(\d+)$/);
    return match ? parseInt(match[1], 10) : null;
  };

  const compareOrderSeriesDesc = (a, b) => {
    const numA = parseOrderSeriesNum(a);
    const numB = parseOrderSeriesNum(b);
    if (numA !== null && numB !== null) {
      if (numB !== numA) return numB - numA;
    } else if (numA !== null) {
      return -1;
    } else if (numB !== null) {
      return 1;
    }
    return new Date(b?.createdAt || b?.updatedAt || 0) - new Date(a?.createdAt || a?.updatedAt || 0);
  };

  const matchingLeads = isCoordTotalListView
    ? allStageLeads.flatMap((item) => {
      const rows = [];
      const stTask = (item.stockTaskStage || '').toLowerCase().trim();
      const prTask = (item.productionTaskStage || '').toLowerCase().trim();
      const itemSub = (item.subStage || '').toLowerCase().trim().replace(/\s+/g, '-');
      const targetStageSlug = currentStage === 'partial' ? 'partial' : 'sample';
      const totalReturnPath = `/order/${targetStageSlug}/coord-total`;

      const isAlreadyPastPrePrinting = [
        'printing',
        'quality-check',
        'packaging',
        'ready-to-pick-up',
        'staging-room',
        'staging-ground',
        'customer-approval-awaiting',
        'payment-confirmation',
        'pending-dispatch',
        'stock-dispatch',
        'vendor-received',
        'received-at-staging-room',
        'vendor-dispatch-at-staging-room',
        'vendor-dispatch',
        'delivery-pending',
        'delivered',
        'customer-support',
      ].includes(itemSub);
      const isEmbItem = isOrderEmbroidery(item);
      const wfParam = isEmbItem ? '&workflow=embroidery' : '&workflow=dtf';

      if (stTask === 'ready_to_pick') {
        rows.push({
          ...item,
          _coordQueueKey: 'verification-to-staging',
          _coordQueueLabel: isEmbItem ? 'From Verification to Staging Room (Embroidery)' : 'From Verification to Staging Room',
          _coordUrl: `/tasks/ready-to-pick?id=${item._id}&stage=${targetStageSlug}&route=verification-to-staging${targetStageSlug === 'sample' ? wfParam : ''}&from=${encodeURIComponent(totalReturnPath)}`,
        });
      }
      if (!isAlreadyPastPrePrinting && stTask === 'completed' && item.stockApproval?.status === 'Approved' && !item.stockHandoverComplete) {
        rows.push({
          ...item,
          _coordQueueKey: 'staging-to-printing',
          _coordQueueLabel: targetStageSlug === 'sample'
            ? (isEmbItem ? 'From Staging Room to Pending Dispatch (Embroidery)' : 'From Staging Room to Printing Room / Pending Dispatch')
            : 'From Staging Room to Printing',
          _coordUrl: `/tasks/ready-to-pick?id=${item._id}&stage=${targetStageSlug}&route=staging-to-printing${targetStageSlug === 'sample' ? wfParam : ''}&from=${encodeURIComponent(totalReturnPath)}`,
        });
      }
      if (!isEmbItem && !isAlreadyPastPrePrinting && (prTask === 'completed' || item.productionApproval?.status === 'Approved') && !item.productionHandoverComplete) {
        rows.push({
          ...item,
          _coordQueueKey: 'logo-cutting-to-printing',
          _coordQueueLabel: 'From Production Staging Room to Printing',
          _coordUrl: `/order/create-lead?id=${item._id}&edit=true&from=${encodeURIComponent(`/order/${targetStageSlug}/ready-to-pick-production`)}&returnTo=${encodeURIComponent(totalReturnPath)}&stage=${targetStageSlug}`,
        });
      }
      if (!isEmbItem && itemSub === 'ready-to-pick-up' && !item.printingHandoverComplete) {
        rows.push({
          ...item,
          _coordQueueKey: 'printing-to-staging',
          _coordQueueLabel: targetStageSlug === 'partial' ? 'From Packaging to Staging Room' : 'From Printing to Staging Room',
          _coordUrl: `/order/create-lead?id=${item._id}&edit=true&from=${encodeURIComponent(`/order/${targetStageSlug}/ready-to-pick-up`)}&returnTo=${encodeURIComponent(totalReturnPath)}&stage=${targetStageSlug}`,
        });
      }
      return rows;
    })
    : currentSubStage === 'completed-orders'
      ? [...allStageLeads].sort((a, b) => {
        const tA = new Date(a?.completedAt || a?.completeCustomerSupportData?.approvedAt || a?.updatedAt || 0).getTime();
        const tB = new Date(b?.completedAt || b?.completeCustomerSupportData?.approvedAt || b?.updatedAt || 0).getTime();
        if (tB !== tA) return tB - tA;
        return compareOrderSeriesDesc(a, b);
      })
      : (currentWorkflow === 'dtf' && currentSubStage === 'all')
        ? [...allStageLeads].sort(compareOrderSeriesDesc)
        : allStageLeads;

  useEffect(() => {
    if (editId && location.pathname !== '/order/create-lead') {
      navigate(`/order/create-lead?id=${editId}&from=${encodeURIComponent(location.pathname)}&stage=${encodeURIComponent(currentStage || 'sample')}`);
    }
  }, [editId, location.pathname, currentStage, currentSubStage]);

  const isFormActive = Boolean(editId || showCreateForm || searchParams.get('mode') === 'new');

  const renderCompletedOrderFullSummary = () => {
    const d = orderApprovalData;
    if (!d) return null;

    const logs = Array.isArray(d.activityLogs) ? d.activityLogs : [];
    const formatDt = (val) => {
      if (!val) return '—';
      const dt = new Date(val);
      if (isNaN(dt.getTime())) return String(val);
      return dt.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    };
    const formatRs = (val) => {
      if (val === undefined || val === null || val === '') return '—';
      const num = Number(val);
      if (isNaN(num)) return String(val);
      return `₹${num.toLocaleString('en-IN')}`;
    };
    const findLog = (pattern) =>
      logs.find((l) => pattern.test(`${l?.action || ''} ${l?.stage || ''} ${l?.details || ''}`));

    // Extract initial Advance & Pending from order creation / conversion log if later overwritten
    const initLog = logs.find((l) =>
      /order created|lead converted to order|order submitted/i.test(`${l?.action || ''} ${l?.details || ''}`)
    );
    const extractChangeValue = (logEntry, labelRegex) => {
      if (!logEntry || !Array.isArray(logEntry.changes)) return null;
      const line = logEntry.changes.find((c) => labelRegex.test(c));
      if (!line) return null;
      const idx = line.indexOf(':');
      return idx >= 0 ? line.slice(idx + 1).trim() : null;
    };

    const custData = d.customerApprovalData || {};
    const partialPayData = d.partialPaymentConfirmationData || {};
    const delivPendingData = d.completeDeliveryPendingData || {};
    const deliveredData = d.completeDeliveredData || {};
    const supportData = d.completeCustomerSupportData || {};

    const initialAdvStr = extractChangeValue(initLog, /^Advance Amount/i) || (custData.paymentStatus ? null : formatRs(d.advanceAmount));
    const initialPendStr = extractChangeValue(initLog, /^Pending Amount/i) || (custData.paymentStatus ? null : formatRs(d.pendingAmount));
    const initialOrderTime = initLog?.timestamp || d.createdAt || d.createdOn;

    const custLog = findLog(/customer approval|sample.*partial|sample.*complete/i);
    const custApprovedAt = custData.approvedAt || custLog?.timestamp;
    const custApprovedBy = custData.approvedBy || custLog?.performedBy || '—';

    const partialPayLog = findLog(/payment confirmation|partial.*complete/i);
    const fullPaidAt =
      custData.paymentStatus === 'fully_received'
        ? (custData.approvedAt || custLog?.timestamp)
        : (partialPayData.paidAt || partialPayLog?.timestamp);
    const fullPaidAmount =
      custData.paymentStatus === 'fully_received'
        ? custData.amountReceived
        : (partialPayData.remainingAmountReceived ?? partialPayData.amountReceived);

    const deliveredLog = findLog(/moved from delivered to.*customer support|delivered/i);
    const completeStageCompletedAt = deliveredData.submittedAt || deliveredLog?.timestamp;

    const supportLog = findLog(/order completed & fulfilled|customer support/i);
    const supportApprovedAt = d.completedAt || supportData.approvedAt || supportLog?.timestamp;
    const supportApprovedBy = supportData.approvedBy || supportLog?.performedBy || '—';

    const currentPending = Number(d.pendingAmount || 0);

    const cardStyle = {
      background: '#ffffff',
      border: '1px solid #e2e8f0',
      borderRadius: '12px',
      padding: '16px 18px',
      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    };
    const rowLabelStyle = { fontSize: '12px', color: '#64748b', fontWeight: 500 };
    const rowValueStyle = { fontSize: '13px', color: '#0f172a', fontWeight: 600, textAlign: 'right' };
    const kvRow = (label, value, highlightColor) => (
      <div
        key={label}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '12px',
          padding: '6px 0',
          borderBottom: '1px dashed #f1f5f9',
        }}
      >
        <span style={rowLabelStyle}>{label}</span>
        <span style={{ ...rowValueStyle, ...(highlightColor ? { color: highlightColor } : {}) }}>{value || '—'}</span>
      </div>
    );

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '22px' }}>
        {/* Completion Header Banner */}
        <div
          style={{
            background: 'linear-gradient(135deg, #f0fdf4 0%, #eff6ff 100%)',
            border: '1px solid #bbf7d0',
            borderRadius: '12px',
            padding: '16px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a' }}>
                Order {d.orderId || ''} — Completed Summary
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 10px',
                  borderRadius: '999px',
                  background: '#16a34a',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={13} /> Completed &amp; Customer Support Approved
              </span>
            </div>
            <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
              {d.companyName || '—'} • Client: <strong>{d.clientName || '—'}</strong> • Sales Exec: <strong>{d.employeeName || '—'}</strong>
              {d.backupEmployee ? ` (Backup: ${d.backupEmployee})` : ''}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Final Completion Date</div>
            <div style={{ fontSize: '13.5px', color: '#15803d', fontWeight: 700 }}>{formatDt(supportApprovedAt)}</div>
          </div>
        </div>

        {/* Payment & Pending Payment History */}
        <div style={cardStyle}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
              paddingBottom: '10px',
              borderBottom: '1px solid #e2e8f0',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
              Payment &amp; Pending Payment Breakdown
            </div>
            <span
              style={{
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '12px',
                fontWeight: 700,
                background: currentPending <= 0 ? '#dcfce7' : '#fef3c7',
                color: currentPending <= 0 ? '#166534' : '#92400e',
                border: `1px solid ${currentPending <= 0 ? '#bbf7d0' : '#fde68a'}`,
              }}
            >
              Current Pending Payment: {currentPending <= 0 ? '₹0 (Fully Settled)' : formatRs(currentPending)}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '14px',
            }}
          >
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
                1. Order Value &amp; Initial Advance
              </div>
              {kvRow('Total Amount', formatRs(d.totalAmount))}
              {kvRow('GST', d.gst ? `${d.gst}%` : '0%')}
              {kvRow('Net Amount', formatRs(d.netAmount || d.totalAmount))}
              {kvRow('Initial Advance (Order Form)', initialAdvStr || '—')}
              {kvRow('Initial Pending (Order Form)', initialPendStr || '—')}
              {kvRow('Order Created On', formatDt(initialOrderTime))}
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
                2. Advance / Partial Payment (Sample Approval)
              </div>
              {custData.paymentStatus === 'partial_received' ? (
                <>
                  {kvRow('Partial Payment Received', formatRs(custData.amountReceived), '#15803d')}
                  {kvRow('Pending After Partial', formatRs(custData.balanceRemaining), '#b45309')}
                  {kvRow('Payment Mode', custData.paymentMode)}
                  {kvRow('Reference ID', custData.paymentReferenceId)}
                  {kvRow('Partial Batch Qty', custData.partialQuantity ? `${custData.partialQuantity} pcs` : '—')}
                  {kvRow('Paid On', formatDt(custApprovedAt))}
                </>
              ) : custData.paymentStatus === 'fully_received' ? (
                <div style={{ fontSize: '12.5px', color: '#475569', paddingTop: '6px' }}>
                  Customer skipped Partial stage by paying the <strong>Full Payment</strong> directly at Sample Customer Approval.
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: '#64748b', paddingTop: '6px' }}>No partial payment record.</div>
              )}
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px' }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#1e293b', marginBottom: '6px' }}>
                3. Full Payment Confirmation
              </div>
              {kvRow('Full / Remaining Amount Paid', formatRs(fullPaidAmount), '#15803d')}
              {kvRow(
                'Payment Stage',
                custData.paymentStatus === 'fully_received'
                  ? 'Sample → Customer Approval'
                  : partialPayData.paymentVerified
                    ? 'Partial → Payment Confirmation'
                    : '—'
              )}
              {kvRow('Payment Mode', custData.paymentStatus === 'fully_received' ? custData.paymentMode : partialPayData.paymentMode)}
              {kvRow(
                custData.paymentStatus === 'fully_received' ? 'Reference ID' : 'Invoice No.',
                custData.paymentStatus === 'fully_received' ? custData.paymentReferenceId : partialPayData.invoiceNumber
              )}
              {kvRow('Full Payment Received On', formatDt(fullPaidAt), '#15803d')}
              {kvRow('Current Pending Balance', formatRs(currentPending), currentPending <= 0 ? '#15803d' : '#b45309')}
            </div>
          </div>
        </div>

        {/* 3 Milestone Cards: Customer Approval, Complete Stage, Customer Support */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '14px',
          }}
        >
          <div style={cardStyle}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginBottom: '8px', paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' }}>
              Customer Approval (Sample Stage)
            </div>
            {kvRow(
              'Approval Status',
              custData.customerApproved === 'yes' || custData.customerApproved === true ? 'Approved by Customer' : '—',
              '#15803d'
            )}
            {kvRow('Approved On', formatDt(custApprovedAt))}
            {kvRow('Recorded By', custApprovedBy)}
            {kvRow(
              'Payment Option',
              custData.paymentStatus === 'fully_received'
                ? 'Full Payment'
                : custData.paymentStatus === 'partial_received'
                  ? 'Partial Payment'
                  : '—'
            )}
            {custData.note && kvRow('Notes', custData.note)}
          </div>

          <div style={cardStyle}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginBottom: '8px', paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' }}>
              Complete Stage Delivery &amp; Completion
            </div>
            {kvRow('Complete Stage ID', d.completeId || '—')}
            {kvRow('Courier & Tracking', delivPendingData.courierName ? `${delivPendingData.courierName} (${delivPendingData.trackingNumber || '—'})` : delivPendingData.trackingNumber)}
            {kvRow('Delivery Address', getResolvedDeliveryAddress(d))}
            {kvRow('Delivered Date', deliveredData.deliveredDate)}
            {kvRow('Received By', deliveredData.receivedBy)}
            {kvRow('POD Number', deliveredData.podNumber)}
            {kvRow('Completed From Complete Stage On', formatDt(completeStageCompletedAt), '#15803d')}
          </div>

          <div style={cardStyle}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', marginBottom: '8px', paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' }}>
              Customer Support Approval
            </div>
            {kvRow('Support Status', supportData.orderFulfilled || d.isCompleted ? 'Approved & Fulfilled' : '—', '#15803d')}
            {kvRow('Client Rating', supportData.clientRating ? `${supportData.clientRating} / 5` : '—')}
            {kvRow('Resolution Status', supportData.supportResolutionStatus)}
            {kvRow('Approved By', supportApprovedBy)}
            {kvRow('Approved On', formatDt(supportApprovedAt), '#15803d')}
            {supportData.feedbackNotes && kvRow('Feedback', supportData.feedbackNotes)}
          </div>
        </div>
      </div>
    );
  };

  if (location.pathname === '/order/create-lead' && isFormActive) {
    const fromUrl = searchParams.get('from') || '';
    const isCompletedOrderDetail = Boolean(
      editId &&
      (fromUrl.includes('/completed-orders') ||
        (orderApprovalData?.subStage || '').toLowerCase().trim() === 'completed-orders')
    );
    const isFromAllTab = fromUrl === '/order/all' || fromUrl.includes('/order/all') || fromUrl.endsWith('/all');
    const isEmbroideryContext = isOrderEmbroidery(orderApprovalData) || fromUrl.includes('/embroidery');
    let fromSub = '';
    if (fromUrl && !isFromAllTab && !isCompletedOrderDetail) {
      const match = fromUrl.match(/\/order\/(?:(?:dtf|embroidery)\/)?(sample|partial|complete)\/([a-z0-9-]+)/);
      if (match && match[2]) {
        fromSub = match[2];
      }
    }
    const resolvedOrderStage = (searchParams.get('stage') || (fromUrl.match(/\/order\/(?:(?:dtf|embroidery)\/)?(sample|partial|complete)/)?.[1]) || currentStage || orderApprovalData?.orderStage || 'sample').toLowerCase();
    const currentSub = (orderApprovalData?.subStage || 'order').toLowerCase().replace(/\s+/g, '-');
    let activeSub = (isFromAllTab || isCompletedOrderDetail) ? 'order' : (fromSub || currentSub);
    if (!isFromAllTab && !isCompletedOrderDetail) {
      if (fromUrl.includes('/pending-dispatch')) activeSub = 'pending-dispatch';
      else if (fromUrl.includes('/stock-dispatch')) activeSub = 'stock-dispatch';
      else if (fromUrl.includes('/vendor-received')) activeSub = 'vendor-received';
      else if (fromUrl.includes('/received-at-staging-room')) activeSub = 'received-at-staging-room';
      else if (fromUrl.includes('/vendor-dispatch-at-staging-room') || fromUrl.includes('/vendor-dispatch')) activeSub = 'received-at-staging-room';
      else if (fromUrl.includes('/ready-to-pick-production')) activeSub = 'ready-to-pick-production';
      else if (fromUrl.includes('/customer-approval-awaiting')) activeSub = 'customer-approval-awaiting';
      else if (fromUrl.includes('/sample/staging-room') || fromUrl.includes('/staging-ground')) activeSub = 'staging-ground';
      else if (fromUrl.includes('/partial/staging-room') || fromUrl.includes('/staging-room')) activeSub = resolvedOrderStage === 'sample' ? 'staging-ground' : 'staging-room';
      else if (fromUrl.includes('/ready-to-pick-up')) activeSub = 'ready-to-pick-up';
      else if (fromUrl.includes('/ready-to-pick')) activeSub = 'ready-to-pick';
      else if (fromUrl.includes('/quality-check')) activeSub = 'quality-check';
      else if (fromUrl.includes('/packaging')) activeSub = 'packaging';
      else if (fromUrl.includes('/payment-confirmation')) activeSub = 'payment-confirmation';
      else if (fromUrl.includes('/delivery-pending')) activeSub = 'delivery-pending';
      else if (fromUrl.includes('/delivered')) activeSub = 'delivered';
      else if (fromUrl.includes('/customer-support')) activeSub = 'customer-support';
      else if (fromUrl.includes('/printing')) activeSub = 'printing';
      else if (fromUrl.includes('/stock')) activeSub = 'stock';
      else if (fromUrl.includes('/dtf-pending')) activeSub = 'dtf-pending';
    }

    const isExecutionStageView = Boolean(
      !isFromAllTab &&
      !isCompletedOrderDetail &&
      editId && (
        activeSub === 'pending-dispatch' ||
        activeSub === 'stock-dispatch' ||
        activeSub === 'vendor-received' ||
        activeSub === 'received-at-staging-room' ||
        activeSub === 'vendor-dispatch-at-staging-room' ||
        activeSub === 'vendor-dispatch' ||
        activeSub === 'dtf-pending' ||
        activeSub === 'stock' ||
        activeSub === 'printing' ||
        activeSub === 'ready-to-pick-up' ||
        activeSub === 'ready-to-pick' ||
        activeSub === 'ready-to-pickup' ||
        activeSub === 'ready-to-pick-production' ||
        activeSub === 'staging-ground' ||
        activeSub === 'customer-approval-awaiting' ||
        activeSub === 'quality-check' ||
        activeSub === 'packaging' ||
        activeSub === 'staging-room' ||
        activeSub === 'payment-confirmation' ||
        activeSub === 'delivery-pending' ||
        activeSub === 'delivered' ||
        activeSub === 'customer-support'
      )
    );

    const hasExecutionStageTabs = Boolean(
      isExecutionStageView &&
      activeSub !== 'dtf-pending' &&
      activeSub !== 'stock'
    );

    if (isExecutionStageView || isCompletedOrderDetail) {
      isReadOnly = !isCEO || !isEditing;
    }

    const isPureLeadRecord = (orderApprovalData?.query || query || '').toLowerCase().trim() === 'lead';
    const isDraftRecord = Boolean(
      orderApprovalData?.approvalStatus === 'Draft' ||
      orderApprovalData?.leadApproval?.status === 'Draft' ||
      orderApprovalData?.isDraft
    );
    const normalizedOrderSub = (orderApprovalData?.subStage || currentSub || 'order').toLowerCase().trim().replace(/\s+/g, '-');
    const isInReviewStage = Boolean(
      editId &&
      !isExecutionStageView &&
      !isCompletedOrderDetail &&
      (normalizedOrderSub === 'order' || normalizedOrderSub === 'review' || normalizedOrderSub === 'new' || normalizedOrderSub === 'leads' || !orderApprovalData?.subStage)
    );
    const canEditRecord = isCEO || isPureLeadRecord || isDraftRecord || isOrderReferredBack || isInReviewStage;
    if (editId && !canEditRecord) {
      isReadOnly = true;
    }
    const hasCeoAssigneeChange = Boolean(
      isCEO &&
      editId &&
      (
        (formData.employeeName || '').trim() !== (orderApprovalData?.employeeName || '').trim() ||
        (formData.backupEmployee || '').trim() !== (orderApprovalData?.backupEmployee || '').trim()
      )
    );

    const getStageTabLabel = (sub) => {
      const s = (sub || '').toLowerCase().trim();
      if (s === 'pending-dispatch') return 'Pending Dispatch';
      if (s === 'stock-dispatch') return 'Stock Dispatch';
      if (s === 'vendor-received') return 'Vendor Received';
      if (s === 'received-at-staging-room' || s === 'vendor-dispatch-at-staging-room' || s === 'vendor-dispatch') return 'Received at Staging Room';
      if (s === 'printing') return 'Printing';
      if (s === 'ready-to-pick' || s === 'ready-to-pickup') return 'From Stock';
      if (s === 'ready-to-pick-production' || s === 'ready-to-pick-prod') return 'From Production Staging Room to Printing';
      if (s === 'ready-to-pick-up') return isCoordinator ? (resolvedOrderStage === 'partial' ? 'From Packaging to Staging Room' : resolvedOrderStage === 'complete' ? 'From Packaging to Ready to Deliver' : 'From Printing to Staging Room') : (resolvedOrderStage === 'sample' ? 'From Printing' : 'From Packaging');
      if (s === 'staging-ground' || s === 'staging-room') return 'Staging Room';
      if (s === 'customer-approval-awaiting' || s === 'customer-approval') return 'Customer Approval Awaiting';
      if (s === 'quality-check') return 'Quality Check';
      if (s === 'packaging') return 'Packaging';
      if (s === 'payment-confirmation') return 'Payment Confirmation';
      if (s === 'delivery-pending') return 'Ready to Deliver';
      if (s === 'delivered') return 'Delivered';
      if (s === 'customer-support') return 'Customer Support';
      return s ? s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : 'Stage Form';
    };

    const isEmbPendingDispatch = isEmbroideryContext && activeSub === 'pending-dispatch';
    const isEmbStockDispatch = isEmbroideryContext && activeSub === 'stock-dispatch';
    const isEmbVendorReceived = isEmbroideryContext && activeSub === 'vendor-received';
    const isEmbVendorDispatch = isEmbroideryContext && (activeSub === 'received-at-staging-room' || activeSub === 'vendor-dispatch-at-staging-room' || activeSub === 'vendor-dispatch');
    const isSamplePickProduction = (resolvedOrderStage === 'sample' || resolvedOrderStage === 'partial') && (activeSub === 'ready-to-pick-production' || activeSub === 'ready-to-pick-prod');
    const isSampleReadyToPick = resolvedOrderStage === 'sample' && (activeSub === 'ready-to-pick' || activeSub === 'ready-to-pickup');
    const isSamplePrinting = resolvedOrderStage === 'sample' && activeSub === 'printing';
    const isSampleReadyToPickup = (resolvedOrderStage === 'sample' || resolvedOrderStage === 'partial' || resolvedOrderStage === 'complete') && activeSub === 'ready-to-pick-up';
    const isSampleStagingGround = resolvedOrderStage === 'sample' && (activeSub === 'staging-ground' || activeSub === 'staging-room');
    const isSampleCustomerApproval = resolvedOrderStage === 'sample' && activeSub === 'customer-approval-awaiting';
    const isPartialQualityCheck = resolvedOrderStage === 'partial' && activeSub === 'quality-check';
    const isPartialPackaging = resolvedOrderStage === 'partial' && activeSub === 'packaging';
    const isPartialStagingRoom = resolvedOrderStage === 'partial' && (activeSub === 'staging-room' || activeSub === 'staging-ground');
    const isPartialPaymentConfirmation = resolvedOrderStage === 'partial' && activeSub === 'payment-confirmation';
    const isCompleteQualityCheck = resolvedOrderStage === 'complete' && activeSub === 'quality-check';
    const isCompleteStagingRoom = resolvedOrderStage === 'complete' && (activeSub === 'staging-room' || activeSub === 'staging-ground');
    const maxEmbTopQty =
      Number(orderApprovalData?.totalQuantity) ||
      (Array.isArray(orderApprovalData?.items) ? orderApprovalData.items.reduce((s, it) => s + (Number(it.quantity) || 0), 0) : 0) ||
      0;
    let isTopSubmitDisabled = false;
    if (editId) {
      if (isEmbPendingDispatch) {
        isTopSubmitDisabled = stageForm.embroideryPendingReasonFlag !== 'no';
      } else if (isEmbStockDispatch) {
        const qd = Number(stageForm.embroideryStockQuantityDispatched);
        isTopSubmitDisabled =
          !stageForm.embroideryStockModeOfDelivery ||
          !qd ||
          isNaN(qd) ||
          qd <= 0 ||
          (maxEmbTopQty > 0 && qd > maxEmbTopQty) ||
          !stageForm.embroideryStockDispatchDate;
      } else if (isEmbVendorReceived) {
        isTopSubmitDisabled =
          (stageForm.embroideryVendorReceived !== 'yes' && stageForm.embroideryVendorReceived !== 'no') ||
          (stageForm.embroideryVendorReceived === 'no' && !stageForm.note?.trim());
      } else if (isEmbVendorDispatch) {
        const qnr = Number(stageForm.embroideryStagingQtyNotReceived);
        isTopSubmitDisabled =
          (stageForm.embroideryVendorDispatchedToStaging !== 'yes' && stageForm.embroideryVendorDispatchedToStaging !== 'no') ||
          (stageForm.embroideryVendorDispatchedToStaging === 'no' && (stageForm.embroideryStagingQtyNotReceived === '' || isNaN(qnr) || qnr < 0));
      } else if (isSamplePickProduction) {
        isTopSubmitDisabled = stageForm.logoReceived !== 'yes';
      } else if (isSampleReadyToPick) {
        isTopSubmitDisabled = stageForm.stockSampleReceived !== 'yes';
      } else if (isSamplePrinting) {
        isTopSubmitDisabled =
          stageForm.stockSampleReceived === 'no' ||
          stageForm.prodSampleReceived === 'no' ||
          stageForm.itemPrinted === 'no' ||
          stageForm.stockSampleReceived !== 'yes' ||
          stageForm.prodSampleReceived !== 'yes' ||
          stageForm.stageStatus !== 'Complete';
      } else if (isSampleReadyToPickup) {
        isTopSubmitDisabled =
          stageForm.printingSampleReceived === 'no' ||
          stageForm.printingSampleReceived !== 'yes' ||
          stageForm.sampleRequirementMatch === false ||
          stageForm.sampleRequirementMatch === 'no' ||
          stageForm.stageStatus !== 'Complete';
      } else if (isSampleStagingGround) {
        isTopSubmitDisabled =
          stageForm.readyToPickSampleReceived === 'no' ||
          stageForm.readyToPickSampleReceived !== 'yes' ||
          stageForm.stageStatus !== 'Complete' ||
          Boolean(!stageForm.rackNo || !stageForm.rackNo.trim());
      } else if (isSampleCustomerApproval) {
        isTopSubmitDisabled =
          !stageForm.customerApproved ||
          stageForm.customerApproved === 'no' ||
          (stageForm.customerApproved === 'yes' && (!stageForm.paymentStatus || stageForm.paymentStatus === 'not_received')) ||
          (stageForm.customerApproved === 'yes' && stageForm.paymentStatus === 'partial_received' && (!stageForm.partialQuantity || Number(stageForm.partialQuantity) <= 0));
      } else if (isPartialQualityCheck) {
        isTopSubmitDisabled =
          stageForm.partialQcStitchingVerified === false ||
          stageForm.partialQcPrintCuringVerified === false ||
          stageForm.partialQcColorConsistencyVerified === false;
      } else if (isPartialPackaging) {
        isTopSubmitDisabled =
          stageForm.partialPackagingPolybagsVerified === false ||
          stageForm.partialPackagingBarcodesAffixed === false;
      } else if (isPartialStagingRoom) {
        isTopSubmitDisabled =
          stageForm.partialStagingBayStaged === false ||
          stageForm.partialStagingCartonCountMatched === false ||
          !stageForm.partialStagingRack ||
          !String(stageForm.partialStagingRack).trim();
      } else if (isPartialPaymentConfirmation) {
        isTopSubmitDisabled =
          stageForm.partialPaidFully === 'no' ||
          !stageForm.partialInvoiceNo ||
          !String(stageForm.partialInvoiceNo).trim() ||
          !stageForm.partialAmountReceived ||
          Number(stageForm.partialAmountReceived) <= 0;
      } else if (isCompleteQualityCheck) {
        isTopSubmitDisabled =
          stageForm.completeQcAuditCompleted === false ||
          stageForm.completeQcZeroDefectSignoff === false;
      } else if (isCompleteStagingRoom) {
        isTopSubmitDisabled =
          stageForm.completeStagingBayStaged === false ||
          stageForm.completeStagingCartonCountMatched === false ||
          !stageForm.completeStagingRack ||
          !String(stageForm.completeStagingRack).trim();
      }
    }

    return (
      <div className="dashboard-page">
        {editId ? (
          <div style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <button
              type="button"
              onClick={handleBackToOrder}
              className="back-to-order-btn"
            >
              <ArrowLeft size={18} />
              <span>{searchParams.get('from')?.includes('/completed-orders') ? 'Back to Completed Orders' : searchParams.get('from')?.includes('/approvals') || isLeadManager ? 'Back to Approvals' : searchParams.get('from')?.includes('/order/leads') || (query || '').toLowerCase().trim() === 'lead' ? 'Back to Leads' : searchParams.get('from')?.endsWith('/all') ? 'Back to All' : 'Back to Order'}</span>
            </button>

            {/* Top Right Action Buttons opposite to Back to Order */}
            {isExecutionStageView ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => handleExecuteStageTransition('refer_back')}
                  disabled={submittingStageAction}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: '#fef2f2',
                    color: '#dc2626',
                    border: '1px solid #fecaca',
                    padding: '9px 18px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: submittingStageAction ? 'not-allowed' : 'pointer',
                  }}
                >
                  <RotateCcw size={15} />
                  <span>Refer Back</span>
                </button>

                <button
                  type="button"
                  id="btn-stage-save-top"
                  onClick={() => handleExecuteStageTransition('save')}
                  disabled={submittingStageAction}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: '#ffffff',
                    color: '#0f172a',
                    border: '1px solid #cbd5e1',
                    padding: '9px 18px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: submittingStageAction ? 'not-allowed' : 'pointer',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                  }}
                >
                  <Save size={15} />
                  <span>{submittingStageAction ? 'Saving...' : 'Save'}</span>
                </button>

                <button
                  type="button"
                  id="btn-stage-submit-top"
                  onClick={isTopSubmitDisabled ? undefined : () => handleExecuteStageTransition('submit')}
                  disabled={submittingStageAction || isTopSubmitDisabled}
                  title={
                    isTopSubmitDisabled
                      ? (isEmbPendingDispatch
                        ? (stageForm.embroideryPendingReasonFlag === 'yes'
                          ? "Reason for Pending is 'Yes'. Submit is disabled; only Save and Refer Back are available."
                          : "Please select Yes or No for Reason for Pending.")
                        : isEmbStockDispatch
                          ? "Please select Mode of Delivery, valid Quantity Dispatched, and Date of Dispatch to submit."
                          : isEmbVendorReceived
                            ? (stageForm.embroideryVendorReceived === 'no'
                              ? "Remarks are mandatory when Vendor Received is 'No'."
                              : "Please select Yes or No before submitting Vendor Received.")
                            : isEmbVendorDispatch
                              ? (stageForm.embroideryVendorDispatchedToStaging === 'no'
                                ? "Please enter a valid Quantity Not Received to submit."
                                : "Please select Yes or No for Number of Quantity Received to submit.")
                              : isSamplePickProduction && stageForm.logoReceived !== 'yes'
                                ? "Please select 'Yes' for Logo Received? before delivering to printing."
                                : isSampleReadyToPick && stageForm.stockSampleReceived !== 'yes'
                                  ? "Please select 'Yes' for Stock Sample Received before delivering to printing."
                                  : isSampleReadyToPickup && (stageForm.sampleRequirementMatch === false || stageForm.sampleRequirementMatch === 'no')
                                    ? "Garments do not match specifications ('No' selected). Submit is disabled; only Save and Refer Back are available."
                                    : isSampleReadyToPickup && stageForm.printingSampleReceived === 'no'
                                      ? "Sample marked as not received from printing. Submit is disabled; only Save and Refer Back are available."
                                      : isSamplePrinting && (stageForm.stockSampleReceived === 'no' || stageForm.prodSampleReceived === 'no' || stageForm.itemPrinted === 'no')
                                        ? "Check is 'No'. Submit is disabled; only Save and Refer Back are available."
                                        : isSampleStagingGround && stageForm.readyToPickSampleReceived === 'no'
                                          ? "Items marked as not received. Submit is disabled; only Save and Refer Back are available."
                                          : isSampleCustomerApproval && stageForm.customerApproved === 'no'
                                            ? "Customer approval is 'No'. Submit is disabled; only Save and Refer Back are available."
                                            : isSampleStagingGround && stageForm.readyToPickSampleReceived === 'yes' && !stageForm.rackNo?.trim()
                                              ? 'Please enter rack number to submit'
                                              : isSampleCustomerApproval && !stageForm.customerApproved
                                                ? 'Please select whether customer approved sample'
                                                : isSampleCustomerApproval && stageForm.customerApproved === 'yes' && (!stageForm.paymentStatus || stageForm.paymentStatus === 'not_received')
                                                  ? 'Please select a valid payment status to submit'
                                                  : isSampleCustomerApproval && stageForm.customerApproved === 'yes' && stageForm.paymentStatus === 'partial_received' && (!stageForm.partialQuantity || Number(stageForm.partialQuantity) <= 0)
                                                    ? 'Please enter partial quantity to submit'
                                                    : isPartialPaymentConfirmation && stageForm.partialPaidFully === 'no'
                                                      ? "Customer has not cleared full payment ('No' selected). Submit is disabled; only Save and Refer Back are available."
                                                      : isPartialPaymentConfirmation && (!stageForm.partialInvoiceNo || !String(stageForm.partialInvoiceNo).trim())
                                                        ? 'Please enter invoice number to submit'
                                                        : isPartialPaymentConfirmation && (!stageForm.partialAmountReceived || Number(stageForm.partialAmountReceived) <= 0)
                                                          ? 'Please enter remaining amount received to submit'
                                                          : isPartialQualityCheck && (stageForm.partialQcStitchingVerified === false || stageForm.partialQcPrintCuringVerified === false || stageForm.partialQcColorConsistencyVerified === false)
                                                            ? "Quality check inspection standards not verified (unchecked). Submit is disabled; only Save and Refer Back are available."
                                                            : isPartialPackaging && (stageForm.partialPackagingPolybagsVerified === false || stageForm.partialPackagingBarcodesAffixed === false)
                                                              ? "Packaging and labeling standards not verified (unchecked). Submit is disabled; only Save and Refer Back are available."
                                                              : isPartialStagingRoom && (stageForm.partialStagingBayStaged === false || stageForm.partialStagingCartonCountMatched === false)
                                                                ? "Staging bay verification standards not verified (unchecked). Submit is disabled; only Save and Refer Back are available."
                                                                : isPartialStagingRoom && (!stageForm.partialStagingRack || !String(stageForm.partialStagingRack).trim())
                                                                  ? "Please enter staging rack/bay identifier to submit."
                                                                  : isCompleteQualityCheck && (stageForm.completeQcAuditCompleted === false || stageForm.completeQcZeroDefectSignoff === false)
                                                                    ? "Final bulk QC standards not verified (unchecked). Submit is disabled; only Save and Refer Back are available."
                                                                    : isCompleteStagingRoom && (stageForm.completeStagingBayStaged === false || stageForm.completeStagingCartonCountMatched === false)
                                                                      ? "Staging bay verification standards not verified (unchecked). Submit is disabled; only Save and Refer Back are available."
                                                                      : isCompleteStagingRoom && (!stageForm.completeStagingRack || !String(stageForm.completeStagingRack).trim())
                                                                        ? "Please enter staging rack/bay identifier to submit."
                                                                        : "Cannot submit while check or radio is 'No'. Only Save and Refer Back are available.")
                      : ''
                  }
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: isTopSubmitDisabled ? '#94a3b8' : '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    padding: '9px 22px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: (submittingStageAction || isTopSubmitDisabled) ? 'not-allowed' : 'pointer',
                    pointerEvents: isTopSubmitDisabled ? 'none' : 'auto',
                    boxShadow: isTopSubmitDisabled ? 'none' : '0 2px 6px rgba(0,0,0,0.15)',
                    opacity: isTopSubmitDisabled ? 0.55 : 1,
                  }}
                >
                  <CheckCircle size={15} />
                  <span>
                    {submittingStageAction
                      ? 'Processing...'
                      : (isSampleReadyToPick || isSamplePickProduction)
                        ? 'Deliver to Printing'
                        : 'Submit'}
                  </span>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {isApprovalReview ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditingItems) {
                          alert('You have unsaved item edits. Please click "Save Items" or "Cancel" in the Add Item section first.');
                          return;
                        }
                        setReferBackReason('');
                        setReferModalOpen(true);
                      }}
                      disabled={submittingLeadAction}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '9px 20px',
                        borderRadius: '8px',
                        background: '#fff',
                        border: '1px solid #ef4444',
                        color: '#dc2626',
                        fontSize: '13.5px',
                        fontWeight: 600,
                        cursor: submittingLeadAction ? 'not-allowed' : 'pointer',
                        boxShadow: '0 1px 3px rgba(239, 68, 68, 0.12)',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <RotateCcw size={15} />
                      <span>Refer Back</span>
                    </button>

                    {isLeadSubmitted ? (
                      <button
                        type="button"
                        disabled={true}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '9px 22px',
                          borderRadius: '8px',
                          background: '#10b981',
                          border: 'none',
                          color: '#fff',
                          fontSize: '13.5px',
                          fontWeight: 600,
                          cursor: 'not-allowed',
                          opacity: 0.95,
                          boxShadow: '0 2px 6px rgba(16,185,129,0.2)'
                        }}
                        title="Order already submitted & approved"
                      >
                        <CheckCircle size={16} />
                        <span>Submitted</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleLeadManagerAction('Approved')}
                        disabled={submittingLeadAction}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '9px 24px',
                          borderRadius: '8px',
                          background: '#059669',
                          border: 'none',
                          color: '#fff',
                          fontSize: '13.5px',
                          fontWeight: 600,
                          cursor: submittingLeadAction ? 'not-allowed' : 'pointer',
                          boxShadow: '0 2px 6px rgba(5,150,105,0.25)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <CheckCircle size={16} />
                        <span>{submittingLeadAction ? 'Submitting...' : 'Submit'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  isReadOnly ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      {hasCeoAssigneeChange && (
                        <button
                          type="button"
                          disabled={isFormSaving}
                          onClick={() => handleSaveExistingOrder('save')}
                          className="btn-primary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '9px 22px',
                            borderRadius: '8px',
                            fontSize: '13px',
                            fontWeight: 600,
                            background: '#059669',
                            border: 'none',
                            opacity: isFormSaving ? 0.5 : 1,
                            cursor: isFormSaving ? 'not-allowed' : 'pointer',
                          }}
                        >
                          <Check size={15} />
                          <span>{isFormSaving ? 'Saving...' : 'Save'}</span>
                        </button>
                      )}
                      {!isCompletedOrderDetail && canEditRecord && (
                        <button
                          type="button"
                          onClick={() => setIsEditing(true)}
                          className="btn-primary"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '9px 20px',
                            borderRadius: '8px',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          <Edit2 size={15} />
                          <span>{(query || '').toLowerCase().trim() === 'lead' ? 'Edit Lead' : 'Edit Order'}</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {(isCEO ||
                        isInReviewStage ||
                        (query || '').toLowerCase().trim() === 'lead' ||
                        ((orderApprovalData?.query || 'lead').toLowerCase().trim() !== 'order' && !isSubmitted) ||
                        orderApprovalData?.approvalStatus === 'Draft' ||
                        orderApprovalData?.leadApproval?.status === 'Draft' ||
                        orderApprovalData?.isDraft) && (
                          <button
                            type="button"
                            disabled={isFormSaving}
                            onClick={() => handleSaveExistingOrder('save')}
                            className="btn-primary"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '9px 22px',
                              borderRadius: '8px',
                              fontSize: '13px',
                              fontWeight: 600,
                              opacity: isFormSaving ? 0.5 : 1,
                              cursor: isFormSaving ? 'not-allowed' : 'pointer',
                            }}
                          >
                            <Check size={15} />
                            <span>{isFormSaving ? 'Saving...' : 'Save'}</span>
                          </button>
                        )}
                    </>
                  )
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '16px' }}>
            <button
              type="button"
              onClick={handlePreviousPage}
              className="back-to-order-btn"
              title="Go to previous page"
            >
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>
            <div>
              <h1 style={{ margin: 0 }}>Create Lead</h1>
              <p style={{ margin: '4px 0 0 0' }}>Fill out the form below to create a new lead.</p>
            </div>
          </div>
        )}

        <div className="dashboard-content">
          {/* Definition Bar & Change Management Process Flow (shown only inside orders, hidden for Coordinator) */}
          {!isCoordinator && editId && (query || '').toLowerCase().trim() === 'order' && renderDefinitionBar()}
          {!isCoordinator && editId && (query || '').toLowerCase().trim() === 'order' && renderChangeManagementBar()}

          {/* Action Success Notification */}
          {actionSuccessMsg && (
            <div className="lead-approval-success-banner" style={{
              background: '#ecfdf5',
              border: '1px solid #10b981',
              borderRadius: '8px',
              padding: '12px 18px',
              marginBottom: '16px',
              color: '#065f46',
              fontSize: '14px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <CheckCircle size={18} color="#059669" />
              <span>{actionSuccessMsg}</span>
            </div>
          )}

          {/* Execution Stage Tabs: [ Stage Name ] and [ Order Form ] */}
          {hasExecutionStageTabs && (
            <div style={{ marginBottom: '16px' }}>
              <div className="stage-tabs-pill-group" style={{ background: '#f1f5f9', padding: '4px', borderRadius: '10px', display: 'inline-flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`stage-tab-pill ${executionActiveTab === 'stage' ? 'active' : ''}`}
                  onClick={() => setExecutionActiveTab('stage')}
                  style={{
                    padding: '8px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    borderRadius: '8px',
                    cursor: 'pointer',
                  }}
                >
                  {getStageTabLabel(activeSub)}
                </button>
                <button
                  type="button"
                  className={`stage-tab-pill ${executionActiveTab === 'order' ? 'active' : ''}`}
                  onClick={() => setExecutionActiveTab('order')}
                  style={{
                    padding: '8px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    borderRadius: '8px',
                    cursor: 'pointer',
                  }}
                >
                  Order Form
                </button>
              </div>
            </div>
          )}

          {/* Stage Clearance & Execution Workflow Card (Directly on the page) */}
          {editId && !orderApprovalData && isExecutionStageView && (!hasExecutionStageTabs || executionActiveTab === 'stage') && (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: '#64748b', fontSize: '14px', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
              <Clock size={22} style={{ animation: 'spin 1.5s linear infinite', marginBottom: '8px' }} />
              <div>Loading order stage details...</div>
            </div>
          )}
          {editId && orderApprovalData && isExecutionStageView && (!hasExecutionStageTabs || executionActiveTab === 'stage') && renderStageWorkflowCard()}

          {isCompletedOrderDetail && orderApprovalData && renderCompletedOrderFullSummary()}



          {editId && isOrderReferredBack && !isExecutionStageView && (
            <div className="referred-back-banner">
              <RotateCcw size={20} style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>
                <strong>Action Required: Order Referred Back for Revisions.</strong>
                {leadAppr.status === 'Referred Back' && leadAppr.note && (
                  <div style={{
                    marginTop: '8px',
                    background: '#ffffff',
                    border: '1px solid #fecaca',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    color: '#991b1b',
                    fontSize: '13px'
                  }}>
                    <strong>Mandatory Note from Lead Manager ({leadAppr.author || 'Lead Manager'}):</strong> "{leadAppr.note}"
                  </div>
                )}
                <div style={{ marginTop: '6px', fontSize: '13px' }}>
                  Please review the manager notes in the clearance tasks below, adjust the required fields in this form, and click <strong>Submit</strong> to send back to Lead Manager for approval.
                </div>
              </div>
            </div>
          )}

          {(!isExecutionStageView || (hasExecutionStageTabs && executionActiveTab === 'order')) && (
            <form className="form-container" onSubmit={handleFormSubmit} ref={formRef}>
              <fieldset disabled={(isExecutionStageView || isCompletedOrderDetail) && !isEditingItems && !isCEO} style={{ border: 'none', padding: 0, margin: 0, width: '100%' }}>
                <div className="form-section">
                  <div className="form-section-title">Lead Form</div>

                  <div className="form-grid">
                    <div className="form-group">
                      <label>Order ID</label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={formData.orderId}
                        onChange={(e) => setFormData({ ...formData, orderId: e.target.value })}
                        placeholder="Auto-generated"
                        style={{ background: 'rgba(0,0,0,0.02)', fontWeight: 600, color: '#1e40af' }}
                      />
                    </div>

                    <div className="form-group" ref={empDropdownRef} style={{ position: 'relative' }}>
                      <label>Employee Name</label>
                      {!isCEO ? (
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={formData.employeeName !== undefined ? formData.employeeName : (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || ''))}
                          style={{
                            background: 'rgba(0,0,0,0.02)',
                            color: '#0f172a',
                            cursor: 'not-allowed',
                          }}
                        />
                      ) : (
                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setEmpSearchOpen(!empSearchOpen);
                              setEmpSearchTerm('');
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              background: '#ffffff',
                              border: empSearchOpen ? '1px solid #3b82f6' : '1px solid #cbd5e1',
                              borderRadius: '8px',
                              fontSize: '14px',
                              color: (formData.employeeName !== undefined ? formData.employeeName : (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || ''))) ? '#0f172a' : '#64748b',
                              cursor: 'pointer',
                              textAlign: 'left',
                              boxShadow: empSearchOpen ? '0 0 0 3px rgba(59, 130, 246, 0.15)' : 'none',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span style={{ fontWeight: 500 }}>
                              {(formData.employeeName !== undefined ? formData.employeeName : (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || ''))) || 'Select Employee'}
                            </span>
                            <ChevronDown size={16} color="#64748b" style={{ transform: empSearchOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
                          </button>

                          {empSearchOpen && (
                            <div
                              style={{
                                position: 'absolute',
                                top: 'calc(100% + 4px)',
                                left: 0,
                                right: 0,
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: '8px',
                                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)',
                                zIndex: 1000,
                                padding: '8px',
                              }}
                            >
                              <div style={{ position: 'relative', marginBottom: '8px' }}>
                                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                <input
                                  type="text"
                                  autoFocus
                                  placeholder="Search employee..."
                                  value={empSearchTerm}
                                  onChange={(e) => setEmpSearchTerm(e.target.value)}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px 8px 32px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    fontSize: '13px',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                    background: '#f8fafc',
                                  }}
                                />
                              </div>

                              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                {employeeList
                                  .filter((name) => {
                                    if (!empSearchTerm.trim()) return true;
                                    return name.toLowerCase().includes(empSearchTerm.toLowerCase().trim());
                                  })
                                  .map((name) => {
                                    const currentVal = formData.employeeName !== undefined ? formData.employeeName : (editId && orderApprovalData?.employeeName ? orderApprovalData.employeeName : (currentUser?.name || ''));
                                    const isSelected = currentVal === name;
                                    return (
                                      <div
                                        key={name}
                                        onClick={() => {
                                          setFormData({ ...formData, employeeName: name });
                                          setEmpSearchOpen(false);
                                        }}
                                        style={{
                                          padding: '8px 12px',
                                          borderRadius: '6px',
                                          fontSize: '13px',
                                          color: isSelected ? '#1e40af' : '#1e293b',
                                          fontWeight: isSelected ? 600 : 400,
                                          backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          marginTop: '2px',
                                        }}
                                        onMouseEnter={(e) => {
                                          if (!isSelected) e.currentTarget.style.backgroundColor = '#f8fafc';
                                        }}
                                        onMouseLeave={(e) => {
                                          if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                                        }}
                                      >
                                        <span>{name}</span>
                                        {isSelected && <Check size={14} color="#1e40af" />}
                                      </div>
                                    );
                                  })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="form-group" ref={backupDropdownRef} style={{ position: 'relative' }}>
                      <label>Back Up Employee</label>
                      {!isCEO ? (
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={(formData.backupEmployee !== undefined ? formData.backupEmployee : (editId && orderApprovalData?.backupEmployee ? orderApprovalData.backupEmployee : '')) || 'None'}
                          style={{
                            background: 'rgba(0,0,0,0.02)',
                            color: (formData.backupEmployee || orderApprovalData?.backupEmployee) ? '#0f172a' : '#94a3b8',
                            cursor: 'not-allowed',
                          }}
                        />
                      ) : (
                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setBackupSearchOpen(!backupSearchOpen);
                              setBackupSearchTerm('');
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '10px 14px',
                              background: '#ffffff',
                              border: backupSearchOpen ? '1px solid #3b82f6' : '1px solid #cbd5e1',
                              borderRadius: '8px',
                              fontSize: '14px',
                              color: (formData.backupEmployee !== undefined ? formData.backupEmployee : (editId && orderApprovalData?.backupEmployee ? orderApprovalData.backupEmployee : '')) ? '#0f172a' : '#64748b',
                              cursor: 'pointer',
                              textAlign: 'left',
                              boxShadow: backupSearchOpen ? '0 0 0 3px rgba(59, 130, 246, 0.15)' : 'none',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span style={{ fontWeight: (formData.backupEmployee || orderApprovalData?.backupEmployee) ? 500 : 400 }}>
                              {(formData.backupEmployee !== undefined ? formData.backupEmployee : (editId && orderApprovalData?.backupEmployee ? orderApprovalData.backupEmployee : '')) || 'Select Backup Employee'}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              {Boolean(formData.backupEmployee !== undefined ? formData.backupEmployee : (editId && orderApprovalData?.backupEmployee ? orderApprovalData.backupEmployee : '')) && (
                                <span
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setFormData({ ...formData, backupEmployee: '' });
                                  }}
                                  title="Clear backup employee"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    width: '18px',
                                    height: '18px',
                                    borderRadius: '50%',
                                    background: '#f1f5f9',
                                    color: '#64748b',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <X size={12} />
                                </span>
                              )}
                              <ChevronDown size={16} color="#64748b" style={{ transform: backupSearchOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
                            </div>
                          </button>

                          {backupSearchOpen && (
                            <div
                              style={{
                                position: 'absolute',
                                top: 'calc(100% + 4px)',
                                left: 0,
                                right: 0,
                                background: '#ffffff',
                                border: '1px solid #cbd5e1',
                                borderRadius: '8px',
                                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)',
                                zIndex: 1000,
                                padding: '8px',
                              }}
                            >
                              <div style={{ position: 'relative', marginBottom: '8px' }}>
                                <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                <input
                                  type="text"
                                  autoFocus
                                  placeholder="Search employee..."
                                  value={backupSearchTerm}
                                  onChange={(e) => setBackupSearchTerm(e.target.value)}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px 8px 32px',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    fontSize: '13px',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                    background: '#f8fafc',
                                  }}
                                />
                              </div>

                              <div style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                {employeeList
                                  .filter((name) => {
                                    if (!backupSearchTerm.trim()) return true;
                                    return name.toLowerCase().includes(backupSearchTerm.toLowerCase().trim());
                                  })
                                  .map((name) => {
                                    const currentVal = (formData.backupEmployee !== undefined ? formData.backupEmployee : (editId && orderApprovalData?.backupEmployee ? orderApprovalData.backupEmployee : ''));
                                    const isSelected = currentVal === name;
                                    return (
                                      <div
                                        key={name}
                                        onClick={() => {
                                          setFormData({ ...formData, backupEmployee: name });
                                          setBackupSearchOpen(false);
                                        }}
                                        style={{
                                          padding: '8px 12px',
                                          borderRadius: '6px',
                                          fontSize: '13px',
                                          color: isSelected ? '#1e40af' : '#1e293b',
                                          fontWeight: isSelected ? 600 : 400,
                                          backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                                          cursor: 'pointer',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'space-between',
                                          marginTop: '2px',
                                        }}
                                        onMouseEnter={(e) => {
                                          if (!isSelected) e.currentTarget.style.backgroundColor = '#f8fafc';
                                        }}
                                        onMouseLeave={(e) => {
                                          if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent';
                                        }}
                                      >
                                        <span>{name}</span>
                                        {isSelected && <Check size={14} color="#2563eb" />}
                                      </div>
                                    );
                                  })}

                                {employeeList.filter((name) => !backupSearchTerm.trim() || name.toLowerCase().includes(backupSearchTerm.toLowerCase().trim())).length === 0 && (
                                  <div style={{ padding: '12px', fontSize: '13px', color: '#94a3b8', textAlign: 'center' }}>
                                    No employee found matching "{backupSearchTerm}"
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="form-group">
                      <label>Created On</label>
                      <input
                        type="text"
                        disabled
                        readOnly
                        value={formData.createdOn || (orderApprovalData?.createdAt ? new Date(orderApprovalData.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0])}
                        style={{ background: 'rgba(0,0,0,0.02)', color: '#0f172a', cursor: 'not-allowed' }}
                      />
                    </div>

                    <div className="form-group">
                      <label>Query</label>
                      <select
                        value={query}
                        onChange={(e) => {
                          const nextQuery = e.target.value;
                          setQuery(nextQuery);
                          if (nextQuery.toLowerCase().trim() === 'lead') {
                            setIsSubmitted(false);
                          }
                        }}
                        disabled={isReadOnly}
                      >
                        <option value="">Select query type...</option>
                        <option value="lead">Lead</option>
                        <option value="order">Order</option>
                      </select>
                    </div>

                    {((query || '').toLowerCase().trim() === 'lead' || (query || '').toLowerCase().trim() === 'order') && (
                      <div className="form-group">
                        <label>Source</label>
                        <select
                          disabled={isReadOnly}
                          value={(formData.source || '').toLowerCase()}
                          onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                        >
                          <option value="">Select source...</option>
                          <option value="instagram">Instagram</option>
                          <option value="ads">Ads</option>
                          <option value="whatsapp">WhatsApp</option>
                          <option value="facebook">Facebook</option>
                          <option value="twitter">Twitter</option>
                        </select>
                      </div>
                    )}

                    {/* <div className="form-group">
                  <label>Query Status</label>
                  <select value={queryStatus} onChange={(e) => setQueryStatus(e.target.value)}>
                    <option value="">Select status...</option>
                    <option value="phone not pick">Phone not pick</option>
                    <option value="not interested">Not interested</option>
                    <option value="call back">Call back</option>
                    <option value="confirmed">Confirmed</option>
                  </select>
                </div> */}

                    <div className="form-group">
                      <label>Company Name {(query || '').toLowerCase().trim() === 'order' ? '*' : ''}</label>
                      <input
                        type="text"
                        required={(query || '').toLowerCase().trim() === 'order'}
                        disabled={isReadOnly}
                        value={formData.companyName}
                        onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label>Client Name {(query || '').toLowerCase().trim() === 'order' ? '*' : ''}</label>
                      <input
                        type="text"
                        required={(query || '').toLowerCase().trim() === 'order'}
                        disabled={isReadOnly}
                        value={formData.clientName}
                        onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label>Company Address {(query || '').toLowerCase().trim() === 'order' ? '*' : ''}</label>
                      <input
                        type="text"
                        required={(query || '').toLowerCase().trim() === 'order'}
                        disabled={isReadOnly}
                        value={formData.companyAddress}
                        onChange={(e) => setFormData({ ...formData, companyAddress: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label>State {(query || '').toLowerCase().trim() === 'order' ? '*' : ''}</label>
                      <select
                        required={(query || '').toLowerCase().trim() === 'order'}
                        disabled={isReadOnly}
                        value={(formData.state || '').toUpperCase()}
                        onChange={(e) => setFormData({ ...formData, state: e.target.value.toUpperCase() })}
                        style={{ textTransform: 'uppercase' }}
                      >
                        <option value="">SELECT STATE / UNION TERRITORY</option>
                        {formData.state && !INDIAN_STATES.includes((formData.state || '').toUpperCase()) && (
                          <option value={(formData.state || '').toUpperCase()}>
                            {(formData.state || '').toUpperCase()}
                          </option>
                        )}
                        {INDIAN_STATES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Pincode</label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={formData.pincode}
                        onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                      />
                    </div>

                    <div className="form-group">
                      <label>Phone Number *</label>
                      <div>
                        <input
                          type="tel"
                          required
                          disabled={isReadOnly}
                          value={formData.phoneNumber}
                          onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                          onBlur={() => setPhoneTouched(true)}
                          placeholder="10-digit mobile number"
                        />
                        {phoneTouched && !/^\d{10}$/.test((formData.phoneNumber || '').trim()) && (
                          <span style={{ color: '#ef4444', fontSize: '12px', display: 'block', marginTop: '4px' }}>
                            Phone number must be of 10 digits
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="form-group" style={{ gridColumn: 2 }}>
                      <label>Repeated Order</label>
                      <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: isReadOnly ? 'default' : 'pointer', fontWeight: 500, fontSize: '14px', margin: 0, color: '#334155' }}>
                          <input
                            type="radio"
                            name="repeatedOrder"
                            value="Yes"
                            disabled={isReadOnly}
                            checked={formData.repeatedOrder === 'Yes'}
                            onChange={(e) => setFormData({ ...formData, repeatedOrder: e.target.value })}
                            style={{ width: 'auto', margin: 0, cursor: isReadOnly ? 'default' : 'pointer', accentColor: '#2563eb' }}
                          />
                          Yes
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: isReadOnly ? 'default' : 'pointer', fontWeight: 500, fontSize: '14px', margin: 0, color: '#334155' }}>
                          <input
                            type="radio"
                            name="repeatedOrder"
                            value="No"
                            disabled={isReadOnly}
                            checked={formData.repeatedOrder === 'No' || !formData.repeatedOrder}
                            onChange={(e) => setFormData({ ...formData, repeatedOrder: e.target.value })}
                            style={{ width: 'auto', margin: 0, cursor: isReadOnly ? 'default' : 'pointer', accentColor: '#2563eb' }}
                          />
                          No
                        </label>
                      </div>
                    </div>

                    {(queryStatus === 'phone not pick' || queryStatus === 'call back') && (
                      <div className="form-group" style={{ gridColumn: 1 }}>
                        <label>Schedule</label>
                        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                          <input
                            type="date"
                            disabled={isReadOnly}
                            value={formData.scheduleDate}
                            onChange={(e) => setFormData({ ...formData, scheduleDate: e.target.value })}
                            style={{ flex: 1, padding: '10px' }}
                          />
                          <input
                            type="time"
                            disabled={isReadOnly}
                            value={formData.scheduleTime}
                            onChange={(e) => setFormData({ ...formData, scheduleTime: e.target.value })}
                            style={{ flex: 1, padding: '10px' }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="form-group" style={{ display: 'block', marginTop: '24px' }}>
                    <label style={{ display: 'block', marginBottom: '8px' }}>Additional Note</label>
                    <textarea
                      rows="4"
                      disabled={isReadOnly}
                      value={formData.additionalNote}
                      onChange={(e) => setFormData({ ...formData, additionalNote: e.target.value })}
                      style={{
                        width: '100%', padding: '12px 14px', borderRadius: '8px',
                        border: '1px solid #cbd5e1', background: 'white', color: '#334155',
                        resize: 'vertical', fontFamily: 'inherit', outline: 'none'
                      }}
                    ></textarea>
                  </div>

                  {!isSubmitted && !isLeadManager && !isApprovalReview && (!editId || (!isReadOnly && (orderApprovalData?.query || 'lead').toLowerCase().trim() === 'lead')) && (
                    <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '32px' }}>
                      <button
                        type="submit"
                        name="save"
                        className="btn-secondary"
                        disabled={isFormSaving}
                        style={{ padding: '10px 24px', opacity: isFormSaving ? 0.5 : 1, cursor: isFormSaving ? 'not-allowed' : 'pointer' }}
                      >
                        {isFormSaving ? 'Saving...' : 'Save'}
                      </button>
                      {(query || '').toLowerCase().trim() !== 'lead' && (
                        <button
                          type="submit"
                          name="submit"
                          className="btn-primary"
                          disabled={!canSubmit || isFormSaving}
                          style={{ padding: '10px 24px', opacity: (canSubmit && !isFormSaving) ? 1 : 0.5, cursor: (canSubmit && !isFormSaving) ? 'pointer' : 'not-allowed' }}
                        >
                          {isFormSaving ? 'Submitting...' : 'Submit'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* MORE INFORMATION FORM */}
                {(isSubmitted || (editId && (orderApprovalData?.query || '').toLowerCase().trim() === 'order') || hasExecutionStageTabs) && (query || '').toLowerCase().trim() === 'order' && (
                  <div className="form-section" ref={orderInfoRef} style={{ marginTop: '24px' }}>
                    <div className="form-section-title">Order Information</div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label>Order Stage *</label>
                        {isCEO ? (
                          <select
                            className="ceo-stage-select"
                            value={(orderStage || 'sample').toLowerCase()}
                            onChange={handleOrderStageChange}
                            disabled={isReadOnly}
                          >
                            <option value="sample">Sample</option>
                            <option value="partial">Partial</option>
                            <option value="complete">Complete</option>
                          </select>
                        ) : (
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={(orderStage || 'sample').replace(/-/g, ' ')}
                            style={{
                              background: 'rgba(0,0,0,0.03)',
                              color: '#334155',
                              fontWeight: 600,
                              textTransform: 'capitalize',
                              cursor: 'not-allowed',
                            }}
                          />
                        )}
                      </div>

                      <div className="form-group">
                        <label>Sub Stage *</label>
                        {isCEO ? (
                          <select
                            className="ceo-stage-select"
                            value={((!subStage || subStage === 'new' || subStage === 'leads') ? 'order' : subStage.toLowerCase().replace(/\s+/g, '-'))}
                            onChange={handleSubStageChange}
                            disabled={isReadOnly}
                          >
                            {(SUB_STAGE_OPTIONS_BY_ORDER_STAGE[(orderStage || 'sample').toLowerCase()] || []).map((opt) => (
                              <option key={opt.slug} value={opt.slug}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            readOnly
                            disabled
                            value={((!subStage || subStage === 'new' || subStage === 'leads') ? 'order' : subStage).replace(/-/g, ' ')}
                            style={{
                              background: 'rgba(0,0,0,0.03)',
                              color: '#334155',
                              fontWeight: 600,
                              textTransform: 'capitalize',
                              cursor: 'not-allowed',
                            }}
                          />
                        )}
                      </div>

                      {/* 1. Logo Design Attachment */}
                      <div className="form-group">
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Paperclip size={15} style={{ color: '#2563eb' }} />
                          <span>Logo Design (Max 5) *</span>
                        </label>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              ref={logoDesignInputRef}
                              type="file"
                              multiple
                              accept="image/*,application/pdf"
                              onChange={(e) => handleFileChange('logoDesign', 'logoDesignName', e)}
                              style={{ display: 'none' }}
                              disabled={isReadOnly}
                            />
                            {!isReadOnly && (formData.logoDesignFiles?.length || 0) < 5 && (
                              <button
                                type="button"
                                onClick={() => logoDesignInputRef.current?.click()}
                                className="btn-secondary"
                                style={{
                                  padding: '7px 12px',
                                  fontSize: '13px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  borderRadius: '8px',
                                  background: 'white',
                                  border: '1px solid #cbd5e1',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <Upload size={14} />
                                {(formData.logoDesignFiles?.length || 0) > 0 ? `Add Files (${formData.logoDesignFiles.length}/5)` : 'Upload Files'}
                              </button>
                            )}
                            {(formData.logoDesignFiles?.length || 0) === 0 && (
                              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                                No file chosen
                              </span>
                            )}
                          </div>
                          {(formData.logoDesignFiles?.length || 0) > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {formData.logoDesignFiles.map((fileObj, idx) => (
                                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                                  <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{idx + 1}.</span>
                                  <button
                                    type="button"
                                    onClick={() => openAttachmentPreview(fileObj.data, fileObj.name || `logo-design-${idx + 1}`)}
                                    title={fileObj.name}
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      padding: 0,
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      color: '#2563eb',
                                      fontWeight: 600,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      textDecoration: 'underline',
                                      maxWidth: '160px',
                                      textAlign: 'left',
                                    }}
                                  >
                                    {fileObj.name || `File ${idx + 1}`}
                                  </button>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFile('logoDesign', 'logoDesignName', logoDesignInputRef, idx)}
                                      style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#ef4444',
                                        cursor: 'pointer',
                                        padding: '0 4px',
                                        fontSize: '15px',
                                        fontWeight: 'bold',
                                        lineHeight: 1
                                      }}
                                      title="Remove file"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 2. Digital Design Attachment */}
                      <div className="form-group">
                        <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Paperclip size={15} style={{ color: '#2563eb' }} />
                          <span>Digital Design (Max 5) *</span>
                        </label>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <input
                              ref={digitalDesignInputRef}
                              type="file"
                              multiple
                              accept="image/*,application/pdf"
                              onChange={(e) => handleFileChange('digitalDesign', 'digitalDesignName', e)}
                              style={{ display: 'none' }}
                              disabled={isReadOnly}
                            />
                            {!isReadOnly && (formData.digitalDesignFiles?.length || 0) < 5 && (
                              <button
                                type="button"
                                onClick={() => digitalDesignInputRef.current?.click()}
                                className="btn-secondary"
                                style={{
                                  padding: '7px 12px',
                                  fontSize: '13px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  borderRadius: '8px',
                                  background: 'white',
                                  border: '1px solid #cbd5e1',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                              >
                                <Upload size={14} />
                                {(formData.digitalDesignFiles?.length || 0) > 0 ? `Add Files (${formData.digitalDesignFiles.length}/5)` : 'Upload Files'}
                              </button>
                            )}
                            {(formData.digitalDesignFiles?.length || 0) === 0 && (
                              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                                No file chosen
                              </span>
                            )}
                          </div>
                          {(formData.digitalDesignFiles?.length || 0) > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {formData.digitalDesignFiles.map((fileObj, idx) => (
                                <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                                  <span style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>{idx + 1}.</span>
                                  <button
                                    type="button"
                                    onClick={() => openAttachmentPreview(fileObj.data, fileObj.name || `digital-design-${idx + 1}`)}
                                    title={fileObj.name}
                                    style={{
                                      border: 'none',
                                      background: 'transparent',
                                      padding: 0,
                                      cursor: 'pointer',
                                      fontSize: '12px',
                                      color: '#2563eb',
                                      fontWeight: 600,
                                      whiteSpace: 'nowrap',
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      textDecoration: 'underline',
                                      maxWidth: '160px',
                                      textAlign: 'left',
                                    }}
                                  >
                                    {fileObj.name || `File ${idx + 1}`}
                                  </button>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFile('digitalDesign', 'digitalDesignName', digitalDesignInputRef, idx)}
                                      style={{
                                        border: 'none',
                                        background: 'transparent',
                                        color: '#ef4444',
                                        cursor: 'pointer',
                                        padding: '0 4px',
                                        fontSize: '15px',
                                        fontWeight: 'bold',
                                        lineHeight: 1
                                      }}
                                      title="Remove file"
                                    >
                                      ×
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Logo Name</label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={formData.logoName}
                          onChange={(e) => setFormData({ ...formData, logoName: e.target.value })}
                          placeholder="Enter logo name"
                        />
                      </div>

                    <div style={{ gridColumn: '1 / -1', margin: '20px 0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                          {!isItemsReadOnly && (
                            <button type="button" onClick={handleAddItem} className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Plus size={16} /> Add Item *
                            </button>
                          )}
                        </div>

                        {/* Top Right Action Button: Lead Manager can edit Add Item section */}
                        {canEditItemsAsManager && !isCompletedOrderDetail && isReadOnly && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {!isEditingItems ? (
                              <button
                                type="button"
                                onClick={handleStartEditItems}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  padding: '7px 14px',
                                  borderRadius: '8px',
                                  background: '#ffffff',
                                  border: '1px solid #0284c7',
                                  color: '#0284c7',
                                  fontSize: '13px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  boxShadow: '0 1px 2px rgba(2, 132, 199, 0.08)',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                <Edit2 size={14} />
                                <span>Edit Items</span>
                              </button>
                            ) : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                  type="button"
                                  onClick={handleCancelEditItems}
                                  disabled={isSavingItems}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '7px 14px',
                                    borderRadius: '8px',
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    color: '#475569',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: isSavingItems ? 'not-allowed' : 'pointer',
                                  }}
                                >
                                  <X size={14} />
                                  <span>Cancel</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleSaveItems}
                                  disabled={isSavingItems}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '7px 16px',
                                    borderRadius: '8px',
                                    background: '#16a34a',
                                    border: 'none',
                                    color: '#ffffff',
                                    fontSize: '13px',
                                    fontWeight: 600,
                                    cursor: isSavingItems ? 'not-allowed' : 'pointer',
                                    boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)',
                                  }}
                                >
                                  <Check size={14} />
                                  <span>{isSavingItems ? 'Saving...' : 'Save Items'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {items.length > 0 && (
                        <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          {items.map((item, itemIdx) => (
                            <div
                              key={item.id || item._id || `item-row-${itemIdx}`}
                              style={{
                                display: 'flex',
                                alignItems: 'flex-end',
                                gap: '10px',
                                padding: '14px 16px',
                                background: '#f8fafc',
                                borderRadius: '12px',
                                border: '1px solid #e2e8f0',
                                flexWrap: 'nowrap',
                                width: '100%',
                                boxSizing: 'border-box',
                                overflowX: 'auto',
                              }}
                            >
                              {(() => {
                                const activeMasterItems = (masterItems || []).filter((m) => m && m.name && m.isActive !== false);
                                const matchedMasterItem = item.item
                                  ? activeMasterItems.find((m) => m.name.toLowerCase().trim() === String(item.item).toLowerCase().trim())
                                  : null;
                                const selectValue =
                                  item.itemType === 'others'
                                    ? 'others'
                                    : matchedMasterItem
                                    ? matchedMasterItem.name
                                    : isTshirt(item)
                                    ? (activeMasterItems.find((m) => ['t-shirt', 't shirt', 'tshirt'].includes(m.name.toLowerCase().trim()))?.name || 'T-Shirt')
                                    : item.item
                                    ? 'others'
                                    : '';

                                return (
                                  <>
                                    <div style={{ flex: '1.1 1 115px', minWidth: '105px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>Item *</label>
                                      <select
                                        required
                                        disabled={isItemsReadOnly}
                                        value={selectValue}
                                        onChange={(e) => {
                                          const selected = e.target.value;
                                          const rowKey = item.id ?? item._id;
                                          if (!selected) {
                                            handleItemChange(rowKey, {
                                              itemType: '',
                                              item: '',
                                              enterItem: '',
                                              printingType: '',
                                              sublimationOption: '',
                                            });
                                          } else if (selected === 'others') {
                                            handleItemChange(rowKey, {
                                              itemType: 'others',
                                              item: item.enterItem || '',
                                              printingType: '',
                                              sublimationOption: '',
                                            });
                                          } else {
                                            const isTshirtSelected = ['t-shirt', 't shirt', 'tshirt'].includes(selected.toLowerCase().trim());
                                            const nextConfig = activeMasterItems.find(
                                              (m) => (m.name || '').trim().toLowerCase() === selected.toLowerCase().trim()
                                            );
                                            const nextFabrics = Array.isArray(nextConfig?.fabrics) ? nextConfig.fabrics.filter(Boolean) : [];
                                            const nextSizes = Array.isArray(nextConfig?.sizes) ? nextConfig.sizes.filter(Boolean) : [];
                                            const nextColors = Array.isArray(nextConfig?.colors) ? nextConfig.colors.filter(Boolean) : [];
                                            handleItemChange(rowKey, {
                                              itemType: isTshirtSelected ? 't-shirt' : selected,
                                              item: selected,
                                              enterItem: '',
                                              ...(nextFabrics.length > 0 && !nextFabrics.includes(item.fabric) ? { fabric: '' } : {}),
                                              ...(nextSizes.length > 0 && !nextSizes.includes(item.size) ? { size: '' } : {}),
                                              ...(nextColors.length > 0 && !nextColors.includes(item.color) ? { color: '' } : {}),
                                            });
                                          }
                                        }}
                                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                      >
                                        <option value="">Select...</option>
                                        {activeMasterItems.map((m) => (
                                          <option key={m._id || m.name} value={m.name}>{m.name}</option>
                                        ))}
                                        <option value="others">Others</option>
                                      </select>
                                    </div>

                                    {selectValue === 'others' && (
                                      <div style={{ flex: '1.2 1 120px', minWidth: '105px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                        <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>Enter Item *</label>
                                        <input
                                          type="text"
                                          required
                                          disabled={isItemsReadOnly}
                                          placeholder="Enter item..."
                                          value={item.enterItem || (item.item !== 'T-Shirt' && item.item !== 'others' ? item.item : '')}
                                          onChange={(e) => handleItemChange(item.id ?? item._id, {
                                            enterItem: e.target.value,
                                            item: e.target.value,
                                          })}
                                          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                        />
                                      </div>
                                    )}
                                  </>
                                );
                              })()}

                              {isCatalogItem(item) && (
                                <div style={{ flex: '1.2 1 125px', minWidth: '115px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                    Printing Type {isTshirt(item) ? '*' : ''}
                                  </label>
                                  <select
                                    required={isTshirt(item)}
                                    disabled={isItemsReadOnly}
                                    value={item.printingType || ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      handleItemChange(item.id ?? item._id, {
                                        printingType: val,
                                        ...(val !== 'Sublimation' ? { sublimationOption: '', sublimation: '' } : {})
                                      });
                                    }}
                                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                  >
                                    <option value="">Select...</option>
                                    <option value="DTF">DTF</option>
                                    <option value="Sublimation">Sublimation</option>
                                    <option value="Embroidery">Embroidery</option>
                                  </select>
                                </div>
                              )}

                              {isCatalogItem(item) && (item.printingType || '') === 'Sublimation' && (
                                <div style={{ flex: '0.8 1 80px', minWidth: '75px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                    Option {isTshirt(item) ? '*' : ''}
                                  </label>
                                  <select
                                    required={isTshirt(item) && (item.printingType || '') === 'Sublimation'}
                                    disabled={isItemsReadOnly}
                                    value={item.sublimationOption || ''}
                                    onChange={(e) => handleItemChange(item.id ?? item._id, 'sublimationOption', e.target.value)}
                                    style={{ padding: '8px 8px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                  >
                                    <option value="">Select...</option>
                                    <option value="1/2">1/2</option>
                                    <option value="1">1</option>
                                  </select>
                                </div>
                              )}

                              {isCatalogItem(item) && (
                                <div style={{ flex: '1.1 1 115px', minWidth: '105px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                    NECKTYPE {isTshirt(item) ? '*' : ''}
                                  </label>
                                  <select
                                    required={isTshirt(item)}
                                    disabled={isItemsReadOnly}
                                    value={
                                      item.neckType
                                        ? (item.neckType.toUpperCase() === 'ROUND NECK' ? 'ROUND NECK' : item.neckType.toUpperCase() === 'COLLAR NECK' ? 'COLLAR NECK' : item.neckType)
                                        : ''
                                    }
                                    onChange={(e) => handleItemChange(item.id ?? item._id, 'neckType', e.target.value)}
                                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                  >
                                    <option value="">Select...</option>
                                    <option value="ROUND NECK">ROUND NECK</option>
                                    <option value="COLLAR NECK">COLLAR NECK</option>
                                    {item.neckType && !['ROUND NECK', 'COLLAR NECK'].includes(item.neckType.toUpperCase()) && (
                                      <option value={item.neckType}>{item.neckType}</option>
                                    )}
                                  </select>
                                </div>
                              )}

                              {(() => {
                                const itemCfg = getSelectedItemConfig(item);
                                const cfgFabrics = Array.isArray(itemCfg?.fabrics) ? itemCfg.fabrics.filter(Boolean) : [];
                                const cfgSizes = Array.isArray(itemCfg?.sizes) ? itemCfg.sizes.filter(Boolean) : [];
                                const cfgColors = Array.isArray(itemCfg?.colors) ? itemCfg.colors.filter(Boolean) : [];
                                const sizeOptions = cfgSizes.length > 0 ? cfgSizes : ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

                                return (
                                  <>
                                    <div style={{ flex: '1 1 95px', minWidth: '85px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                        Fabric *
                                      </label>
                                      {cfgFabrics.length > 0 ? (
                                        <select
                                          required
                                          disabled={isItemsReadOnly}
                                          value={item.fabric || ''}
                                          onChange={(e) => handleItemChange(item.id ?? item._id, 'fabric', e.target.value)}
                                          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                        >
                                          <option value="">Select...</option>
                                          {cfgFabrics.map((fab) => (
                                            <option key={fab} value={fab}>{fab}</option>
                                          ))}
                                          {item.fabric && !cfgFabrics.includes(item.fabric) && (
                                            <option value={item.fabric}>{item.fabric}</option>
                                          )}
                                        </select>
                                      ) : (
                                        <input
                                          type="text"
                                          required
                                          disabled={isItemsReadOnly}
                                          value={item.fabric || ''}
                                          onChange={(e) => handleItemChange(item.id ?? item._id, 'fabric', e.target.value)}
                                          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                        />
                                      )}
                                    </div>
                                    <div style={{ flex: '0.8 1 70px', minWidth: '60px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>Quantity *</label>
                                      <input
                                        type="number"
                                        required
                                        disabled={isItemsReadOnly}
                                        value={item.quantity || ''}
                                        onChange={(e) => handleItemChange(item.id ?? item._id, 'quantity', e.target.value)}
                                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                      />
                                    </div>
                                    <div style={{ flex: '0.9 1 85px', minWidth: '75px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>Price Per Piece *</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        required
                                        disabled={isItemsReadOnly}
                                        placeholder="0.00"
                                        value={item.pricePerPiece ?? ''}
                                        onChange={(e) => handleItemChange(item.id ?? item._id, 'pricePerPiece', e.target.value)}
                                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                      />
                                    </div>
                                    <div style={{ flex: '0.8 1 75px', minWidth: '65px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>
                                        Size {isTshirt(item) ? '*' : ''}
                                      </label>
                                      <select
                                        required={isTshirt(item)}
                                        disabled={isItemsReadOnly}
                                        value={item.size || ''}
                                        onChange={(e) => handleItemChange(item.id ?? item._id, 'size', e.target.value)}
                                        style={{ padding: '8px 6px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                      >
                                        <option value="">Select...</option>
                                        {sizeOptions.map((sz) => (
                                          <option key={sz} value={sz}>{sz}</option>
                                        ))}
                                        {item.size && !sizeOptions.includes(item.size) && (
                                          <option value={item.size}>{item.size}</option>
                                        )}
                                      </select>
                                    </div>
                                    <div style={{ flex: '1 1 95px', minWidth: '85px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                      <label style={{ fontSize: '12px', fontWeight: 600, color: '#475569', whiteSpace: 'nowrap' }}>Color *</label>
                                      {cfgColors.length > 0 ? (
                                        <select
                                          required
                                          disabled={isItemsReadOnly}
                                          value={item.color || ''}
                                          onChange={(e) => handleItemChange(item.id ?? item._id, 'color', e.target.value)}
                                          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', background: 'white', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                        >
                                          <option value="">Select...</option>
                                          {cfgColors.map((col) => (
                                            <option key={col} value={col}>{col}</option>
                                          ))}
                                          {item.color && !cfgColors.includes(item.color) && (
                                            <option value={item.color}>{item.color}</option>
                                          )}
                                        </select>
                                      ) : (
                                        <input
                                          type="text"
                                          required
                                          disabled={isItemsReadOnly}
                                          value={item.color || ''}
                                          onChange={(e) => handleItemChange(item.id ?? item._id, 'color', e.target.value)}
                                          style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', outline: 'none', fontSize: '13px', width: '100%', boxSizing: 'border-box' }}
                                        />
                                      )}
                                    </div>
                                  </>
                                );
                              })()}
                              {!isItemsReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(item.id ?? item._id)}
                                  title="Remove item"
                                  style={{
                                    flex: '0 0 auto',
                                    height: '36px',
                                    background: 'none',
                                    border: 'none',
                                    color: '#ef4444',
                                    cursor: 'pointer',
                                    padding: '6px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    marginBottom: '1px',
                                    borderRadius: '6px',
                                  }}
                                >
                                  <Trash2 size={18} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                      <div className="form-group">
                        <label>Total Quantity (pcs) *</label>
                        <input
                          type="number"
                          required
                          readOnly
                          disabled
                          value={formData.totalQuantity}
                          style={{
                            width: '100%',
                            background: 'rgba(0,0,0,0.03)',
                            color: '#334155',
                            fontWeight: 600,
                            cursor: 'not-allowed',
                          }}
                        />
                      </div>

                      <div className="form-group">
                        <label>Total Amount *</label>
                        <input
                          type="number"
                          required
                          readOnly
                          disabled
                          value={formData.totalAmount}
                          style={{
                            background: 'rgba(0,0,0,0.03)',
                            color: '#334155',
                            fontWeight: 600,
                            cursor: 'not-allowed',
                          }}
                        />
                      </div>

                      <div className="form-group">
                        <label>GST (in percentage)</label>
                        <input
                          type="number"
                          step="0.01"
                          disabled={isReadOnly}
                          value={formData.gst}
                          onChange={(e) => setFormData({ ...formData, gst: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Net Amount *</label>
                        <input
                          type="number"
                          required
                          readOnly
                          disabled
                          value={formData.netAmount}
                          style={{
                            background: 'rgba(0,0,0,0.03)',
                            color: '#334155',
                            fontWeight: 600,
                            cursor: 'not-allowed',
                          }}
                        />
                      </div>

                      <div className="form-group">
                        <label>Advance Amount *</label>
                        <input
                          type="number"
                          required
                          disabled={isReadOnly}
                          value={formData.advanceAmount}
                          onChange={(e) => setFormData({ ...formData, advanceAmount: e.target.value })}
                        />
                      </div>

                      <div className="form-group">
                        <label>Pending Amount *</label>
                        <input
                          type="number"
                          required
                          readOnly
                          disabled
                          value={formData.pendingAmount}
                          style={{
                            background: 'rgba(0,0,0,0.03)',
                            color: '#334155',
                            fontWeight: 600,
                            cursor: 'not-allowed',
                          }}
                        />
                      </div>

                      <div className="form-group">
                        <label>Urgency *</label>
                        <select
                          required
                          disabled={isReadOnly}
                          value={formData.urgency}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              urgency: val,
                              ...(val.toLowerCase() !== 'yes' ? { deliveryDate: getDefaultDeliveryDate() } : {})
                            }));
                          }}
                        >
                          <option value="">Select urgency...</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </div>

                      <div className="form-group">
                        <label>Delivery Date *</label>
                        <input
                          type="date"
                          required
                          value={formData.deliveryDate}
                          onChange={(e) => setFormData({ ...formData, deliveryDate: e.target.value })}
                          disabled={isReadOnly || formData.urgency?.toLowerCase() !== 'yes'}
                          style={
                            isReadOnly || formData.urgency?.toLowerCase() !== 'yes'
                              ? { background: 'rgba(0,0,0,0.03)', cursor: isReadOnly ? 'default' : 'not-allowed', color: '#64748b' }
                              : {}
                          }
                          title={formData.urgency?.toLowerCase() !== 'yes' ? "Only editable when Urgency is 'Yes'" : ""}
                        />
                      </div>

                      <div className="form-group">
                        <label>Mode of Delivery</label>
                        <select
                          disabled={isReadOnly}
                          value={formData.modeOfDelivery}
                          onChange={(e) => setFormData({ ...formData, modeOfDelivery: e.target.value })}
                        >
                          <option value="">Select mode...</option>
                          <option value="cash on delivery">Cash on Delivery</option>
                          <option value="transportation">Transportation</option>
                          <option value="courier">Courier</option>
                          <option value="self pick up">Self Pick up</option>
                        </select>
                      </div>
                    </div>

                    {((!isExecutionStageView && !isCompletedOrderDetail && !isLeadManager && !isApprovalReview) || hasCeoAssigneeChange) && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '32px' }}>
                        {editId && isReadOnly && hasCeoAssigneeChange && (
                          <button
                            type="button"
                            disabled={isFormSaving}
                            onClick={() => handleSaveExistingOrder('save')}
                            className="btn-primary"
                            style={{ padding: '10px 28px', background: '#059669', border: 'none', opacity: isFormSaving ? 0.5 : 1, cursor: isFormSaving ? 'not-allowed' : 'pointer' }}
                          >
                            {isFormSaving ? 'Saving...' : 'Save Changes'}
                          </button>
                        )}
                        {!isExecutionStageView && !isCompletedOrderDetail && !isLeadManager && !isApprovalReview && editId && isReadOnly && canEditRecord && (
                          <button
                            type="button"
                            onClick={() => setIsEditing(true)}
                            className="btn-primary"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '10px 28px' }}
                          >
                            <Edit2 size={16} /> Edit Order
                          </button>
                        )}

                        {!isExecutionStageView && !isCompletedOrderDetail && !isLeadManager && !isApprovalReview && editId && !isReadOnly && (
                          <>
                            {(() => {
                              const isLeadRecord = (query || '').toLowerCase().trim() === 'lead';
                              const isLeadToOrder = (orderApprovalData?.query || 'lead').toLowerCase().trim() !== 'order' && (query || '').toLowerCase().trim() === 'order';
                              const isDraft = orderApprovalData?.approvalStatus === 'Draft' || orderApprovalData?.leadApproval?.status === 'Draft' || orderApprovalData?.isDraft;
                              if (!isCEO && !isInReviewStage && !isLeadRecord && !isLeadToOrder && !isDraft) return null;
                              return (
                                <>
                                  <button
                                    type="button"
                                    disabled={isFormSaving}
                                    onClick={() => handleSaveExistingOrder('save')}
                                    className="btn-secondary"
                                    style={{ padding: '10px 24px', opacity: isFormSaving ? 0.5 : 1, cursor: isFormSaving ? 'not-allowed' : 'pointer' }}
                                  >
                                    {isFormSaving ? 'Saving...' : 'Save Changes'}
                                  </button>
                                  {(isLeadToOrder || isDraft) && (
                                    <button
                                      type="button"
                                      disabled={isFormSaving}
                                      onClick={() => handleSaveExistingOrder('submit')}
                                      className="btn-primary"
                                      style={{ padding: '10px 32px', opacity: isFormSaving ? 0.5 : 1, cursor: isFormSaving ? 'not-allowed' : 'pointer' }}
                                    >
                                      {isFormSaving
                                        ? 'Submitting...'
                                        : isLeadToOrder
                                        ? 'Submit'
                                        : 'Submit Order'}
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                          </>
                        )}

                        {!editId && (
                          <button
                            type="button"
                            disabled={isFormSaving}
                            onClick={handleOrderSubmit}
                            className="btn-primary"
                            style={{ padding: '10px 32px', opacity: isFormSaving ? 0.5 : 1, cursor: isFormSaving ? 'not-allowed' : 'pointer' }}
                          >
                            {isFormSaving ? 'Submitting...' : 'Submit'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

              </fieldset>
            </form>
          )}

          {/* Refer Back Modal for Lead Manager / Approval Review */}
          {referModalOpen && (
            <div
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.65)',
                backdropFilter: 'blur(3px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 9999,
                padding: '20px',
              }}
              onClick={() => setReferModalOpen(false)}
            >
              <div
                style={{
                  background: '#ffffff',
                  borderRadius: '16px',
                  width: '100%',
                  maxWidth: '460px',
                  boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)',
                  border: '1px solid #e2e8f0',
                  overflow: 'hidden',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 20px',
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                      Refer Back Order
                    </h3>
                    <p style={{ margin: '3px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                      Order #{formData.orderId || orderApprovalData?.sampleId || 'ORD'} • {formData.clientName || 'Client'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReferModalOpen(false)}
                    style={{
                      border: 'none',
                      background: '#f1f5f9',
                      borderRadius: '8px',
                      padding: '6px',
                      cursor: 'pointer',
                      color: '#475569',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div style={{ padding: '20px' }}>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: '#334155',
                      marginBottom: '8px',
                    }}
                  >
                    Reason for Referral (Mandatory) <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <textarea
                    autoFocus
                    rows={4}
                    value={referBackReason}
                    onChange={(e) => setReferBackReason(e.target.value)}
                    placeholder="Enter instructions or changes required for the sales executive..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      boxSizing: 'border-box',
                      background: '#ffffff',
                      outline: 'none',
                    }}
                  />

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'flex-end',
                      gap: '12px',
                      marginTop: '20px',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setReferModalOpen(false)}
                      className="btn-secondary"
                      style={{ padding: '8px 18px', fontSize: '13px' }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={submittingLeadAction}
                      onClick={async () => {
                        if (!referBackReason.trim()) {
                          alert('Additional note is mandatory with every refer back.');
                          return;
                        }
                        await handleLeadManagerAction('Referred Back', referBackReason);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 20px',
                        borderRadius: '8px',
                        background: '#dc2626',
                        border: 'none',
                        color: '#ffffff',
                        fontSize: '13px',
                        fontWeight: 600,
                        cursor: submittingLeadAction ? 'not-allowed' : 'pointer',
                      }}
                    >
                      <RotateCcw size={14} />
                      <span>{submittingLeadAction ? 'Submitting...' : 'Confirm Referral'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ACTIVITY LOG SECTION (Shown in all opened applications across all profiles and stages) */}
          {Boolean(editId) && (
            <div
              className="order-tasks-wrapper"
              style={{
                marginTop: '20px',
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '16px 20px',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
              }}
            >
              <div
                className="tasks-section-header"
                style={{
                  display: 'flex',
                  justifyContent: 'flex-start',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '18px',
                  paddingBottom: '12px',
                  borderBottom: '1px solid #e2e8f0',
                  marginBottom: '14px',
                }}
              >
                <div className="tasks-section-title" style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                  Activity Log
                </div>

                {/* Three Horizontal Mini Tabs (Left Aligned next to Activity Log) */}
                <div
                  style={{
                    display: 'inline-flex',
                    background: '#f1f5f9',
                    padding: '3px',
                    borderRadius: '8px',
                    gap: '4px',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  {[
                    { key: 'department', label: 'Department Log' },
                    { key: 'application', label: 'Application Log' },
                    { key: 'inventory', label: 'Inventory Log' },
                  ].map((tab) => {
                    const isActive = activeActivityTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveActivityTab(tab.key)}
                        style={{
                          border: 'none',
                          background: isActive ? '#ffffff' : 'transparent',
                          color: isActive ? '#2563eb' : '#475569',
                          fontWeight: isActive ? 700 : 600,
                          fontSize: '12.5px',
                          padding: '6px 14px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          boxShadow: isActive ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* MINI TAB 1: DEPARTMENT LOG */}
              {activeActivityTab === 'department' && (
                (() => {
                  const isLeadApproved =
                    leadAppr.status === 'Approved' ||
                    orderApprovalData?.leadApproval?.status === 'Approved' ||
                    orderApprovalData?.approvalStatus === 'Approved' ||
                    Boolean(
                      orderApprovalData?.dtfPendingAt ||
                      orderApprovalData?.stockAt ||
                      orderApprovalData?.printingAt ||
                      orderApprovalData?.readyToPickUpAt ||
                      orderApprovalData?.stagingRoomAt ||
                      orderApprovalData?.customerApprovalAwaitingAt ||
                      orderApprovalData?.completedAt
                    );

                  if (!isLeadApproved) {
                    return (
                      <div
                        style={{
                          padding: '24px 20px',
                          textAlign: 'center',
                          color: '#64748b',
                          fontSize: '13.5px',
                          background: '#f8fafc',
                          borderRadius: '8px',
                          border: '1px dashed #cbd5e1',
                        }}
                      >
                        No tasks assigned yet. Department tasks will be initiated once the Lead Manager approves the order.
                      </div>
                    );
                  }

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {/* Task 0 - Lead Manager */}
                      <div className="order-task-card">
                        <div className="task-col-left">
                          <div className="task-title">Task 0 - Lead Manager Clearance</div>
                          <div className="task-manager-subtitle">{leadAppr.author || 'Sarah Jenkins'} (Lead Manager)</div>
                        </div>

                        <div className="task-col-center">
                          <span className="task-status-label">Status</span>
                          <span
                            className={`task-status-pill ${leadAppr.status === 'Approved'
                              ? 'approved'
                              : leadAppr.status === 'Referred Back'
                                ? 'referred'
                                : 'pending'
                              }`}
                          >
                            {leadAppr.status || 'Pending'}
                          </span>
                        </div>

                        <div className="task-col-right">
                          <span className="task-note-label">Lead Manager Notes</span>
                          {leadAppr.note ? (
                            <div
                              className={`task-note-content ${leadAppr.status === 'Referred Back' ? 'referred' : ''
                                }`}
                            >
                              {leadAppr.note}
                            </div>
                          ) : (
                            <div className="task-note-placeholder">
                              {leadAppr.status === 'Approved'
                                ? 'Approved by Lead Manager'
                                : 'Awaiting Review'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Task 1 - Stock Room */}
                      <div className="order-task-card">
                        <div className="task-col-left">
                          <div className="task-title">Task 1 - Stock Room</div>
                          <div className="task-manager-subtitle">Elena Rostova (Stock Room Manager)</div>
                        </div>

                        <div className="task-col-center">
                          <span className="task-status-label">Status</span>
                          <span
                            className={`task-status-pill ${stockAppr.status === 'Approved'
                              ? 'approved'
                              : stockAppr.status === 'Referred Back'
                                ? 'referred'
                                : 'pending'
                              }`}
                          >
                            {stockAppr.status || 'Pending'}
                          </span>
                        </div>

                        <div className="task-col-right">
                          <span className="task-note-label">Stock Room Notes</span>
                          {stockAppr.note ? (
                            <div
                              className={`task-note-content ${stockAppr.status === 'Referred Back' ? 'referred' : ''
                                }`}
                            >
                              {stockAppr.note}
                            </div>
                          ) : (
                            <div className="task-note-placeholder">
                              {stockAppr.status === 'Approved'
                                ? 'Approved by Stock Room'
                                : 'Awaiting Review'}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Task 2 - Production Room (Only for DTF workflows; Embroidery has single Stock Room task) */}
                      {!isOrderEmbroidery(orderApprovalData || { printingType: formData?.printingType, items }) && (
                        <div className="order-task-card">
                          <div className="task-col-left">
                            <div className="task-title">Task 2 - Production Room</div>
                            <div className="task-manager-subtitle">Marcus Vance (Production Lead)</div>
                          </div>

                          <div className="task-col-center">
                            <span className="task-status-label">Status</span>
                            <span
                              className={`task-status-pill ${prodAppr.status === 'Approved'
                                ? 'approved'
                                : prodAppr.status === 'Referred Back'
                                  ? 'referred'
                                  : 'pending'
                                }`}
                            >
                              {prodAppr.status || 'Pending'}
                            </span>
                          </div>

                          <div className="task-col-right">
                            <span className="task-note-label">Production Notes</span>
                            {prodAppr.note ? (
                              <div
                                className={`task-note-content ${prodAppr.status === 'Referred Back' ? 'referred' : ''
                                  }`}
                              >
                                {prodAppr.note}
                              </div>
                            ) : (
                              <div className="task-note-placeholder">
                                {prodAppr.status === 'Approved'
                                  ? 'Approved by Production'
                                  : 'Awaiting Review'}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()
              )}

              {/* MINI TAB 2: APPLICATION LOG */}
              {activeActivityTab === 'application' && (() => {
                const d = orderApprovalData || {};
                const rawLogs = Array.isArray(d.activityLogs) ? d.activityLogs : [];
                const combinedLogs = [];

                const normStage = (d.orderStage || 'sample').toLowerCase().trim();
                const normSub = (d.subStage || 'order').toLowerCase().trim().replace(/\s+/g, '-');
                const isOrd = (d.query || query || 'lead').toLowerCase().trim() === 'order';
                const sampleSubOrder = ['order', 'dtf-pending', 'stock', 'printing', 'ready-to-pick-up', 'staging-ground', 'customer-approval-awaiting'];
                const curSampleIdx = normStage === 'sample' ? (normSub === 'staging-room' ? 5 : sampleSubOrder.indexOf(normSub)) : sampleSubOrder.length;

                const hasLogMatching = (regex) =>
                  rawLogs.some((l) => regex.test(`${l.action || ''} ${l.stage || ''} ${l.details || ''}`));

                // 1. Creation Log
                if (!hasLogMatching(/created/i) && (d._id || editId)) {
                  const initChanges = [];
                  if (d.orderId || formData.orderId) initChanges.push(`Order ID: ${d.orderId || formData.orderId}`);
                  if (d.employeeName || formData.employeeName) initChanges.push(`Employee Name: ${d.employeeName || formData.employeeName}`);
                  initChanges.push(`Query Type: ${isOrd ? 'order' : 'lead'}`);
                  if (d.source || formData.source) initChanges.push(`Source: ${d.source || formData.source}`);
                  if (d.companyName || formData.companyName) initChanges.push(`Company Name: ${d.companyName || formData.companyName}`);
                  if (d.clientName || formData.clientName) initChanges.push(`Client Name: ${d.clientName || formData.clientName}`);
                  if (d.phoneNumber || formData.phoneNumber) initChanges.push(`Phone Number: ${d.phoneNumber || formData.phoneNumber}`);
                  if (isOrd) {
                    if (d.totalQuantity) initChanges.push(`Total Quantity: ${d.totalQuantity} pcs`);
                    if (d.totalAmount) initChanges.push(`Total Amount: ₹${d.totalAmount}`);
                    if (d.netAmount) initChanges.push(`Net Amount: ₹${d.netAmount}`);
                    if (Array.isArray(d.items) && d.items.length > 0) {
                      d.items.forEach((it, idx) => {
                        const name = it.item || it.enterItem || it.itemType || 'Item';
                        initChanges.push(
                          `Item #${idx + 1} (${name}): Printing: ${it.printingType || '-'}, Fabric: ${it.fabric || '-'}, Qty: ${it.quantity || 0} pcs, Size: ${it.size || '-'}, Color: ${it.color || '-'}`
                        );
                      });
                    }
                  }
                  combinedLogs.push({
                    action: isOrd ? 'Order Created & Submitted' : 'Lead Created & Saved',
                    stage: isOrd ? 'Sample → Review' : 'Leads',
                    performedBy: d.employeeName || formData.employeeName || 'Sales Executive',
                    role: 'Sales Executive',
                    details: isOrd
                      ? `Application (${d.orderId || formData.orderId || 'Order'}) created and submitted by ${d.employeeName || 'Sales Executive'}. Sent to Sample → Review for Lead Manager Clearance.`
                      : `Lead application (${d.orderId || formData.orderId || 'Lead'}) created and saved to Leads by ${d.employeeName || 'Sales Executive'}.`,
                    changes: initChanges,
                    timestamp: d.createdAt || new Date().toISOString(),
                  });
                }

                // 2. Task 0 - Lead Manager Clearance & Move to DTF Pending
                const leadManagerApproved =
                  d.leadApproval?.status === 'Approved' ||
                  curSampleIdx >= 1 ||
                  normStage === 'partial' ||
                  normStage === 'complete' ||
                  (Array.isArray(d.approvalComments) && d.approvalComments.some((c) => /lead manager/i.test(c.role || '') && c.status === 'Approved'));

                if (isOrd && leadManagerApproved && !hasLogMatching(/Task 0|Lead Manager Approved/i)) {
                  const lmComment = Array.isArray(d.approvalComments)
                    ? d.approvalComments.find((c) => /lead manager/i.test(c.role || '') && c.status === 'Approved')
                    : null;
                  const lmAuthor = d.leadApproval?.author || lmComment?.author || 'Sarah Jenkins';
                  const lmNote = d.leadApproval?.note || lmComment?.comment || 'Approved by Lead Manager';
                  combinedLogs.push({
                    action: 'Task 0 - Approved by Lead Manager (Moved to DTF Pending)',
                    stage: 'Sample → DTF Pending',
                    performedBy: lmAuthor,
                    role: 'Lead Manager',
                    details: `Task 0 (Lead Manager Clearance) approved by ${lmAuthor} (Lead Manager). Application moved from Sample → Review to Sample → DTF Pending, and assigned to Stock Room Manager (Elena Rostova) & Production Room (Marcus Vance).`,
                    changes: [
                      'From Stage: Sample → Review',
                      'To Stage: Sample → DTF Pending',
                      'Task 0 (Lead Manager Clearance): Approved',
                      'Assigned Task 1: Stock Room Clearance (Elena Rostova — Verification)',
                      'Assigned Task 2: Production Room Clearance (Marcus Vance — Logo Printing)',
                      ...(lmNote ? [`Lead Manager Note: "${lmNote}"`] : []),
                    ],
                    timestamp: d.leadApproval?.updatedAt || lmComment?.createdAt || d.createdAt,
                  });
                }

                // 3. Stock Room Manager Flow (Verification -> Ready to Pick -> Staging Room -> Task 1 Approved)
                const stStage = (d.stockTaskStage || '').toLowerCase();
                const stData = d.stockTaskData || {};
                const isStockVerified =
                  stData.verificationSubmitted ||
                  ['ready_to_pick', 'staging_room', 'completed'].includes(stStage) ||
                  d.stockApproval?.status === 'Approved';
                const isStockReadyToPickDone =
                  stData.readyToPickSubmitted ||
                  ['staging_room', 'completed'].includes(stStage) ||
                  d.stockApproval?.status === 'Approved';
                const isStockApproved =
                  stStage === 'completed' || d.stockApproval?.status === 'Approved';

                if (isOrd && isStockVerified && !hasLogMatching(/Stock Task - Verification|Verification Submitted|Verification Completed/i)) {
                  const sampleQty = stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1;
                  const stockChanges = [
                    'From: Sample → DTF Pending / Task 1 Stock Room (Verification)',
                    'To: Stock Room → Ready to Pick',
                    `Stock Availability Verified: ${stData.isStockAvailable === false ? 'Partial / Deficit Noted' : 'Yes (In Stock)'}`,
                    `Sample Quantity Allocated: ${sampleQty} pcs`,
                  ];
                  if (stData.stockDepreciation) {
                    stockChanges.push(`Remaining Stock After Sample Deduction: ${stData.stockDepreciation}`);
                  }
                  combinedLogs.push({
                    action: 'Stock Room Manager - Verification Completed (Moved to Ready to Pick)',
                    stage: 'Stock Room → Ready to Pick',
                    performedBy: d.stockApproval?.author || 'Elena Rostova',
                    role: 'Stock Room Manager',
                    details: `Stock Room inventory verification completed by ${d.stockApproval?.author || 'Elena Rostova'} (Stock Room Manager). Application moved from Stock Verification to Ready to Pick.`,
                    changes: stockChanges,
                    timestamp: stData.verifiedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                if (isOrd && isStockReadyToPickDone && !hasLogMatching(/Stock Task - Ready To Pick|Ready to Pick Submitted|Ready to Pick Completed/i)) {
                  combinedLogs.push({
                    action: 'Stock Room Manager - Ready to Pick Completed (Moved to Staging Room)',
                    stage: 'Stock Room → Staging Room',
                    performedBy: d.stockApproval?.author || 'Elena Rostova',
                    role: 'Stock Room Manager',
                    details: `Sample items picked and verified in Ready to Pick by ${d.stockApproval?.author || 'Elena Rostova'} (Stock Room Manager). Application moved from Ready to Pick to Staging Room.`,
                    changes: [
                      'From: Stock Room → Ready to Pick',
                      'To: Stock Room → Staging Room',
                      `Sample Received in Ready to Pick: ${stData.readyToPickReceived === false ? 'No' : 'Yes'}`,
                    ],
                    timestamp: stData.readyToPickAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                if (isOrd && isStockApproved && !hasLogMatching(/Task 1 - Stock Room Approved/i)) {
                  const stAuthor = d.stockApproval?.author || 'Elena Rostova';
                  const stNote = d.stockApproval?.note || 'Approved by Stock Room';
                  combinedLogs.push({
                    action: 'Task 1 - Stock Room Clearance Approved',
                    stage: 'Stock Room → Approved',
                    performedBy: stAuthor,
                    role: 'Stock Room Manager',
                    details: `Staging Room verification completed and Task 1 (Stock Room Clearance) approved by ${stAuthor} (Stock Room Manager). Stock items released to Sample → Stock / Printing.`,
                    changes: [
                      'From: Stock Room → Staging Room',
                      'To: Task 1 Stock Room Clearance Approved (Released to Sample → Stock / Printing)',
                      'Task 1 Status: Approved',
                      `Sample Quantity Released: ${stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1} pcs`,
                      ...(stNote ? [`Stock Room Note: "${stNote}"`] : []),
                    ],
                    timestamp: stData.stagingApprovedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                // 4. Production Room Flow (Logo Printing -> Logo Cutting -> Staging Room -> Task 2 Approved)
                const prStage = (d.productionTaskStage || '').toLowerCase();
                const prData = d.productionTaskData || {};
                const isLogoPrintingDone =
                  prData.printingSubmitted ||
                  ['logo_cutting', 'staging_room', 'completed'].includes(prStage) ||
                  d.productionApproval?.status === 'Approved';
                const isLogoCuttingDone =
                  prData.cuttingSubmitted ||
                  ['staging_room', 'completed'].includes(prStage) ||
                  d.productionApproval?.status === 'Approved';
                const isProdApproved =
                  prStage === 'completed' || d.productionApproval?.status === 'Approved';

                if (isOrd && isLogoPrintingDone && !hasLogMatching(/Logo Printing Submitted|Logo Printing Completed/i)) {
                  const prChanges = [
                    'From: Sample → DTF Pending / Task 2 Production Room (Logo Printing)',
                    'To: Production Room → Logo Cutting',
                  ];
                  if (prData.logosPrinted !== undefined && prData.logosPrinted !== '') {
                    prChanges.push(`Logos Printed: ${prData.logosPrinted} pcs`);
                  }
                  if (prData.logosGivenForCutting !== undefined && prData.logosGivenForCutting !== '') {
                    prChanges.push(`Logos Given for Cutting: ${prData.logosGivenForCutting} pcs`);
                  }
                  combinedLogs.push({
                    action: 'Production Room - Logo Printing Completed (Moved to Logo Cutting)',
                    stage: 'Production Room → Logo Cutting',
                    performedBy: d.productionApproval?.author || 'Marcus Vance',
                    role: 'Production Lead',
                    details: `DTF / Logo Printing completed in Production Room by ${d.productionApproval?.author || 'Marcus Vance'} (Production Lead). Application moved from Logo Printing to Logo Cutting.`,
                    changes: prChanges,
                    timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                if (isOrd && isLogoCuttingDone && !hasLogMatching(/Logo Cutting Submitted|Logo Cutting Completed/i)) {
                  const cutChanges = [
                    'From: Production Room → Logo Cutting',
                    'To: Production Room → Staging Room',
                  ];
                  if (prData.sampleLogosCount !== undefined && prData.sampleLogosCount !== '') {
                    cutChanges.push(`Logos Cut: ${prData.sampleLogosCount} pcs`);
                  }
                  combinedLogs.push({
                    action: 'Production Room - Logo Cutting Completed (Moved to Staging Room)',
                    stage: 'Production Room → Staging Room',
                    performedBy: d.productionApproval?.author || 'Marcus Vance',
                    role: 'Production Lead',
                    details: `Logo Cutting completed in Production Room by ${d.productionApproval?.author || 'Marcus Vance'} (Production Lead). Moved to Production Staging Room.`,
                    changes: cutChanges,
                    timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                if (isOrd && isProdApproved && !hasLogMatching(/Task 2 - Production Approved|Task 2 - Production Room Approved/i)) {
                  const prAuthor = d.productionApproval?.author || 'Marcus Vance';
                  const prNote = d.productionApproval?.note || 'Approved by Production Lead';
                  const prApproveChanges = [
                    'From: Production Room → Staging Room',
                    'To: Task 2 Production Room Clearance Approved (Sent to Floor Coordinator)',
                    'Task 2 Status: Approved',
                  ];
                  if (prData.logosForPrinting !== undefined && prData.logosForPrinting !== '') {
                    prApproveChanges.push(`Logos for Printing: ${prData.logosForPrinting} pcs`);
                  }
                  if (prData.sampleLogosCount !== undefined && prData.sampleLogosCount !== '') {
                    prApproveChanges.push(`Sample Logos Released: ${prData.sampleLogosCount} pcs`);
                  }
                  if (prNote) {
                    prApproveChanges.push(`Production Note: "${prNote}"`);
                  }
                  combinedLogs.push({
                    action: 'Task 2 - Production Room Clearance Approved',
                    stage: 'Production Room → Approved',
                    performedBy: prAuthor,
                    role: 'Production Lead',
                    details: `Production Staging Room verification completed and Task 2 (Production Room Clearance) approved by ${prAuthor} (Production Lead). Released to Floor Coordinator.`,
                    changes: prApproveChanges,
                    timestamp: d.productionApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                // 5. How Application Came to Sample -> Stock (from DTF Pending / Stock Room & Production Clearance)
                if (isOrd && curSampleIdx >= 2 && !hasLogMatching(/Moved from DTF Pending to Sample → Stock|Moved to Sample → Stock/i)) {
                  combinedLogs.push({
                    action: 'Moved to Sample → Stock (From DTF Pending & Department Clearance)',
                    stage: 'Sample → Stock',
                    performedBy: d.employeeName || 'Sales / Operations',
                    role: 'Order Workflow',
                    details: `Application moved from Sample → DTF Pending (and Stock Room / Production Room processing) to Sample → Stock for physical inventory & stock allocation verification.`,
                    changes: [
                      'From Stage: Sample → DTF Pending (after Task 0 Lead Manager Clearance)',
                      'To Stage: Sample → Stock',
                      'DTF Film Preparation: Prepared, printed, and verified in DTF Pending',
                      `Stock Room Status (Task 1 - Elena Rostova): ${d.stockApproval?.status || (isStockVerified ? 'In Progress' : 'Pending')}`,
                      `Production Room Status (Task 2 - Marcus Vance): ${d.productionApproval?.status || (isLogoPrintingDone ? 'In Progress' : 'Pending')}`,
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                // 6. How Application Came to Sample -> Printing (from Sample -> Stock & Stock/Production Room Clearances)
                if (isOrd && curSampleIdx >= 3 && !hasLogMatching(/Moved to Printing|Moved from Stock to Sample → Printing|Moved to Sample → Printing/i)) {
                  combinedLogs.push({
                    action: 'Moved to Sample → Printing (From Sample → Stock & Department Clearances)',
                    stage: 'Sample → Printing',
                    performedBy:
                      d.stockApproval?.author && d.productionApproval?.author
                        ? `${d.stockApproval.author} & ${d.productionApproval.author}`
                        : d.employeeName || 'Operations',
                    role: 'Stock & Production Clearance',
                    details: `Application moved to Sample → Printing after Sample → Stock verification and both Task 1 (Stock Room Manager - Elena Rostova) & Task 2 (Production Lead - Marcus Vance) clearances were approved.`,
                    changes: [
                      'From Stage: Sample → Stock (with Stock Room & Production Room Clearances Approved)',
                      'To Stage: Sample → Printing',
                      'Stock Allocation: Verified and allocated for Printing stage',
                      `Stock Sample Released (Elena Rostova): ${stData.sampleDeduction !== undefined ? stData.sampleDeduction : 1} pcs`,
                      `Production Logo Sample Released (Marcus Vance): ${prData.sampleLogosCount !== undefined ? prData.sampleLogosCount : 1} pcs`,
                    ],
                    timestamp: d.productionApproval?.updatedAt || d.stockApproval?.updatedAt || d.updatedAt || d.createdAt,
                  });
                }

                // 7. How Application Came to Sample -> Ready to Pick Up (from Sample -> Printing)
                if (isOrd && curSampleIdx >= 4 && !hasLogMatching(/Moved from Printing to Sample → Ready To Pick Up|Moved to Sample → Ready to Pick Up/i)) {
                  const pData = d.printingStageData || {};
                  combinedLogs.push({
                    action: 'Moved to Sample → Ready to Pick Up (From Sample → Printing)',
                    stage: 'Sample → Ready to Pick Up',
                    performedBy: d.employeeName || 'Printing Operator',
                    role: 'Printing Stage',
                    details: `Sample Printing completed and verified. Application moved from Sample → Printing to Sample → Ready to Pick Up.`,
                    changes: [
                      'From Stage: Sample → Printing',
                      'To Stage: Sample → Ready to Pick Up',
                      `Stock Sample Received in Printing: ${pData.stockSampleReceived === 'no' ? 'No' : 'Yes'}`,
                      `Production Logo Received in Printing: ${pData.prodSampleReceived === 'no' ? 'No' : 'Yes'}`,
                      `Printed Count: ${pData.printedCount ?? 1} pcs`,
                      `Ready to Pick Up Count: ${pData.readyToPickupCount ?? 1} pcs`,
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                // 8. How Application Came to Sample -> Staging Ground (from Sample -> Ready to Pick Up)
                if (isOrd && curSampleIdx >= 5 && !hasLogMatching(/Moved from Ready To Pick Up to Sample → Staging Ground|Moved to Sample → Staging Ground/i)) {
                  const rtpData = d.sampleReadyToPickUpData || {};
                  combinedLogs.push({
                    action: 'Moved to Sample → Staging Ground (From Sample → Ready to Pick Up)',
                    stage: 'Sample → Staging Ground',
                    performedBy: d.employeeName || 'Staging Operator',
                    role: 'Ready to Pick Up Stage',
                    details: `Sample received from Printing in Ready to Pick Up and verified against client specifications. Application moved from Sample → Ready to Pick Up to Sample → Staging Ground.`,
                    changes: [
                      'From Stage: Sample → Ready to Pick Up',
                      'To Stage: Sample → Staging Ground',
                      'Sample Received from Printing: Yes',
                      `Final Samples for Staging Room: ${rtpData.stagingCount ?? rtpData.readyToPickupCount ?? 1} pcs`,
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                // 9. How Application Came to Sample -> Customer Approval Awaiting (from Sample -> Staging Ground)
                if (isOrd && curSampleIdx >= 6 && !hasLogMatching(/Moved from Staging Ground to Sample → Customer Approval Awaiting|Moved to Sample → Customer Approval Awaiting/i)) {
                  const sgData = d.sampleStagingGroundData || {};
                  combinedLogs.push({
                    action: 'Moved to Sample → Customer Approval Awaiting (From Sample → Staging Ground)',
                    stage: 'Sample → Customer Approval Awaiting',
                    performedBy: d.employeeName || 'Staging Operator',
                    role: 'Staging Ground Stage',
                    details: `Sample verified in Staging Ground${sgData.rackNo ? ` (Rack No: ${sgData.rackNo})` : ''}. Application moved from Sample → Staging Ground to Sample → Customer Approval Awaiting.`,
                    changes: [
                      'From Stage: Sample → Staging Ground',
                      'To Stage: Sample → Customer Approval Awaiting',
                      'Items Received from Ready to Pick: Yes',
                      ...(sgData.rackNo ? [`Staged on Rack No.: ${sgData.rackNo}`] : []),
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                // 10. Transition to Partial / Complete if applicable
                if (isOrd && (normStage === 'partial' || normStage === 'complete') && !hasLogMatching(/Partial →/i)) {
                  const caData = d.customerApprovalData || {};
                  combinedLogs.push({
                    action: 'Customer Sample Approved — Moved to Partial Stage',
                    stage: 'Partial → Order',
                    performedBy: d.employeeName || 'Sales Executive',
                    role: 'Sales Executive',
                    details: `Customer approved the sample in Sample → Customer Approval Awaiting. Application advanced from Sample stage to Partial → Order.`,
                    changes: [
                      'From Stage: Sample → Customer Approval Awaiting',
                      'To Stage: Partial → Order',
                      'Customer Approved Sample: Yes',
                      ...(caData.paymentStatus ? [`Payment Status: ${String(caData.paymentStatus).replace(/_/g, ' ')}`] : []),
                      ...(caData.amountReceived !== undefined ? [`Amount Received: ₹${caData.amountReceived}`] : []),
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                if (isOrd && normStage === 'complete' && !hasLogMatching(/Complete →/i)) {
                  combinedLogs.push({
                    action: 'Partial Payment Confirmed — Moved to Complete Stage',
                    stage: 'Complete → Order',
                    performedBy: d.employeeName || 'Sales Executive',
                    role: 'Sales Executive',
                    details: `Partial stage payment confirmation completed. Application advanced from Partial → Payment Confirmation to Complete → Order.`,
                    changes: [
                      'From Stage: Partial → Payment Confirmation',
                      'To Stage: Complete → Order',
                    ],
                    timestamp: d.updatedAt || d.createdAt,
                  });
                }

                // 11. Include any approvalComments not already covered
                if (Array.isArray(d.approvalComments) && d.approvalComments.length > 0) {
                  d.approvalComments.forEach((c) => {
                    const commentText = (c.comment || '').trim();
                    const isAlreadyCovered =
                      combinedLogs.some((l) => (l.changes || []).some((ch) => commentText && ch.includes(commentText))) ||
                      rawLogs.some((l) => (l.changes || []).some((ch) => commentText && ch.includes(commentText))) ||
                      (/lead manager/i.test(c.role || '') && c.status === 'Approved') ||
                      (/stock/i.test(c.role || '') && c.status === 'Approved' && isStockApproved) ||
                      (/production/i.test(c.role || '') && c.status === 'Approved' && isProdApproved);

                    if (!isAlreadyCovered) {
                      combinedLogs.push({
                        action: `${c.role || 'Department'} - ${c.status || 'Update'}`,
                        stage: d.orderStage ? `${d.orderStage.toUpperCase()} → ${(d.subStage || 'order').replace(/-/g, ' ').toUpperCase() === 'ORDER' ? 'REVIEW' : (d.subStage || 'order').replace(/-/g, ' ').toUpperCase()}` : 'Sample → Review',
                        performedBy: c.author || 'Manager',
                        role: c.role || 'Manager',
                        details: c.comment || `Application ${c.status || 'updated'} by ${c.author || 'Manager'}.`,
                        changes: c.comment ? [`Note: "${c.comment}"`] : [],
                        timestamp: c.createdAt || d.updatedAt || d.createdAt,
                      });
                    }
                  });
                }

                // 12. Append all recorded activityLogs (Order Edited, Lead Edited, stage transitions, etc.)
                rawLogs.forEach((l) => combinedLogs.push(l));

                // Always display latest activity log first (reverse chronological order)
                combinedLogs.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {combinedLogs.length === 0 ? (
                      <div
                        style={{
                          padding: '30px 20px',
                          textAlign: 'center',
                          color: '#64748b',
                          background: '#f8fafc',
                          borderRadius: '10px',
                          border: '1px dashed #cbd5e1',
                          fontSize: '13.5px',
                        }}
                      >
                        No application activity recorded yet.
                      </div>
                    ) : (
                      combinedLogs.map((logItem, idx) => {
                        const timeStr = logItem.timestamp
                          ? new Date(logItem.timestamp).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                            hour12: true,
                          })
                          : '—';
                        const isReferBack = /refer/i.test(logItem.action || '');
                        const isEdit = /edit/i.test(logItem.action || '');
                        const badgeBg = isReferBack ? '#fef2f2' : isEdit ? '#eff6ff' : '#ecfdf5';
                        const badgeColor = isReferBack ? '#dc2626' : isEdit ? '#2563eb' : '#059669';
                        const badgeBorder = isReferBack ? '#fecaca' : isEdit ? '#bfdbfe' : '#a7f3d0';

                        return (
                          <div
                            key={logItem._id || idx}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderLeft: `4px solid ${badgeColor}`,
                              borderRadius: '10px',
                              padding: '14px 18px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                flexWrap: 'wrap',
                                gap: '10px',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                <span
                                  style={{
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    padding: '2px 7px',
                                    borderRadius: '5px',
                                    background: '#e2e8f0',
                                    color: '#334155',
                                  }}
                                >
                                  #{idx + 1}
                                </span>
                                <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a' }}>
                                  {logItem.action || 'Application Activity'}
                                </span>
                                {logItem.stage && (
                                  <span
                                    style={{
                                      fontSize: '11.5px',
                                      fontWeight: 600,
                                      padding: '2px 9px',
                                      borderRadius: '999px',
                                      background: badgeBg,
                                      color: badgeColor,
                                      border: `1px solid ${badgeBorder}`,
                                    }}
                                  >
                                    Stage: {logItem.stage}
                                  </span>
                                )}
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                                  By: <strong style={{ color: '#0f172a' }}>{logItem.performedBy || 'User'}</strong>
                                  {logItem.role ? ` (${logItem.role})` : ''}
                                </span>
                                <span
                                  style={{
                                    fontSize: '11.5px',
                                    fontWeight: 600,
                                    color: '#64748b',
                                    background: '#ffffff',
                                    padding: '3px 9px',
                                    borderRadius: '6px',
                                    border: '1px solid #e2e8f0',
                                  }}
                                >
                                  {timeStr}
                                </span>
                              </div>
                            </div>

                            {logItem.details && (
                              <div style={{ fontSize: '13px', color: '#334155', lineHeight: 1.45 }}>
                                {logItem.details}
                              </div>
                            )}

                            {Array.isArray(logItem.changes) && logItem.changes.length > 0 && (
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '4px',
                                  background: '#ffffff',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  padding: '9px 12px',
                                  marginTop: '2px',
                                }}
                              >
                                <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                  Process Flow &amp; Captured Changes
                                </div>
                                {logItem.changes.map((chg, cIdx) => (
                                  <div
                                    key={cIdx}
                                    style={{
                                      fontSize: '12.5px',
                                      color: '#1e293b',
                                      fontWeight: 500,
                                      display: 'flex',
                                      alignItems: 'flex-start',
                                      gap: '6px',
                                    }}
                                  >
                                    <span style={{ color: '#2563eb', fontWeight: 700 }}>•</span>
                                    <span>{chg}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                );
              })()}

              {/* MINI TAB 3: INVENTORY LOG (Kept empty as requested) */}
              {activeActivityTab === 'inventory' && (
                <div
                  style={{
                    minHeight: '100px',
                    background: '#f8fafc',
                    border: '1px dashed #cbd5e1',
                    borderRadius: '10px',
                  }}
                />
              )}
            </div>
          )}
        </div>
        {previewImageModal && (
          <div
            onClick={() => setPreviewImageModal(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.65)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '520px',
                background: '#ffffff',
                borderRadius: '14px',
                overflow: 'hidden',
                boxShadow: '0 20px 50px rgba(0, 0, 0, 0.3)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  borderBottom: '1px solid #e2e8f0',
                  background: '#f8fafc',
                }}
              >
                <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: '12px' }}>
                  {previewImageModal.name}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewImageModal(null)}
                  title="Close"
                  style={{
                    border: 'none',
                    background: '#e2e8f0',
                    color: '#0f172a',
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <X size={16} />
                </button>
              </div>
              <div style={{ padding: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center', background: '#f1f5f9' }}>
                {previewImageModal.src.startsWith('data:application/pdf') || previewImageModal.src.toLowerCase().endsWith('.pdf') ? (
                  <iframe
                    src={previewImageModal.src}
                    title={previewImageModal.name}
                    style={{ width: '100%', height: '65vh', border: 'none', borderRadius: '8px', background: '#fff' }}
                  />
                ) : (
                  <img
                    src={previewImageModal.src}
                    alt={previewImageModal.name}
                    style={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain', borderRadius: '8px' }}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const isPrintingListView = currentSubStage === 'printing';
  const isReadyToPickListView =
    currentSubStage === 'ready-to-pick-up' ||
    currentSubStage === 'ready-to-pick' ||
    currentSubStage === 'ready-to-pick-production' ||
    currentSubStage === 'ready-to-pick-printing';
  const isStagingRoomListView =
    currentSubStage === 'staging-room' ||
    currentSubStage === 'staging-ground' ||
    location.pathname.includes('/staging-room') ||
    location.pathname.includes('/staging-ground') ||
    Boolean(statusParam);
  const isCustomerApprovalListView = currentSubStage === 'customer-approval-awaiting';
  const isAllOrdersListView = currentSubStage === 'all';

  const ALL_TABLE_COLUMNS = [
    { key: 'orderId', label: 'Order ID' },
    { key: 'companyName', label: 'Company' },
    { key: 'employeeName', label: 'Employee' },
    { key: 'phoneNumber', label: 'Phone' },
    { key: 'orderStage', label: 'Stage' },
    { key: 'subStage', label: 'Sub Stage' },
    ...(isStagingRoomListView ? [
      { key: 'daysInStaging', label: 'Days in Staging' },
      { key: 'stagingAlert', label: 'Rerack SLA Alert' },
    ] : []),
    ...(!isReadyToPickListView ? [{ key: 'stageStatus', label: 'Stage Status' }] : []),
    ...(!isPrintingListView ? [
      { key: 'totalQuantity', label: 'Quantity' },
      ...(!isReadyToPickListView && !isStagingRoomListView && !isCustomerApprovalListView ? [{ key: 'clearanceStatus', label: 'Clearance Status' }] : []),
    ] : []),
    ...(isAllOrdersListView ? [{ key: 'createdOn', label: 'Created On' }] : []),
    { key: 'query', label: 'Query' },
    { key: 'clientName', label: 'Client Name' },
    { key: 'companyAddress', label: 'Company Address' },
    { key: 'state', label: 'State' },
    { key: 'pincode', label: 'Pincode' },
    { key: 'source', label: 'Source' },
    { key: 'repeatedOrder', label: 'Repeated Order' },
    { key: 'additionalNote', label: 'Additional Note' },
    { key: 'logoName', label: 'Logo Name' },
    { key: 'totalAmount', label: 'Total Amount' },
    { key: 'gst', label: 'GST (%)' },
    { key: 'netAmount', label: 'Net Amount' },
    { key: 'advanceAmount', label: 'Advance Amount' },
    { key: 'pendingAmount', label: 'Pending Amount' },
    { key: 'urgency', label: 'Urgency' },
    { key: 'deliveryDate', label: 'Delivery Date' },
    { key: 'modeOfDelivery', label: 'Mode of Delivery' },
    { key: 'items', label: 'Add Items' },
  ];

  const stagingCounts = (() => {
    if (!isStagingView) return { all: 0, return: 0, warning: 0, normal: 0 };
    const now = Date.now();
    let total = 0;
    let ret = 0;
    let warn = 0;
    let norm = 0;
    leadsList.forEach((item) => {
      const stage = (item.orderStage || '').toLowerCase().trim();
      const sub = (item.subStage || '').toLowerCase().trim().replace(/_/g, '-');
      const stockStage = (item.stockTaskStage || '').toLowerCase().trim().replace(/_/g, '-');
      if (item.isCompleted || stage === 'complete' || sub === 'delivered' || sub === 'customer-support') return;
      const isStaging =
        sub.includes('staging') ||
        stockStage.includes('staging') ||
        stage.includes('staging') ||
        (stage === 'partial' && Boolean(item.partialStagingRoomData?.stagedRackNumber));
      if (!isStaging) return;
      total++;
      const dStr = item.stagingEnteredAt || item.updatedAt || item.createdAt || item.date;
      const orderDate = dStr ? new Date(dStr).getTime() : now;
      const daysPassed = Math.max(0, Math.floor((now - orderDate) / (1000 * 60 * 60 * 24)));
      if (daysPassed > 7) ret++;
      else if (daysPassed > 5) warn++;
      else norm++;
    });
    return { all: total, return: ret, warning: warn, normal: norm };
  })();

  return (
    <div className="page-container">
      {/* Upper Navigation: Back button placed above the card */}
      <div style={{ marginBottom: '14px', display: 'flex', alignItems: 'center' }}>
        <button
          type="button"
          onClick={handlePreviousPage}
          className="back-to-order-btn"
          title="Go to previous page"
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>
      </div>

      <div className="chart-card hover-scale" style={{ display: 'flex', flexDirection: 'column', minHeight: '400px' }}>
        <div className="chart-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div className="chart-title-sec" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ textTransform: 'capitalize', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <LayoutGrid size={18} color="#64748b" /> {location.pathname === '/order/create-lead' ? 'Leads' : (currentSection || 'Order Management')}
              </h3>
            </div>
            {isStagingRoomListView && (
              <div style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '6px' }}>
                {statusParam === 'return' ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: '#dc2626',
                      color: '#ffffff',
                      boxShadow: '0 1px 3px rgba(220, 38, 38, 0.25)',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#ffffff', display: 'inline-block' }} />
                    Rerack &gt; 7d ({stagingCounts.return})
                  </span>
                ) : statusParam === 'warning' ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: '#d97706',
                      color: '#ffffff',
                      boxShadow: '0 1px 3px rgba(217, 119, 6, 0.25)',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#ffffff', display: 'inline-block' }} />
                    Warning &gt; 5d ({stagingCounts.warning})
                  </span>
                ) : statusParam === 'normal' ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: '#059669',
                      color: '#ffffff',
                      boxShadow: '0 1px 3px rgba(5, 150, 105, 0.25)',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#ffffff', display: 'inline-block' }} />
                    Normal ≤ 5d ({stagingCounts.normal})
                  </span>
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: '#2563eb',
                      color: '#ffffff',
                      boxShadow: '0 1px 3px rgba(37, 99, 235, 0.25)',
                    }}
                  >
                    All Staging ({stagingCounts.all})
                  </span>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }} ref={columnSettingsRef}>
            {(isCEO || isAdmin) && (
              <div ref={overviewDropdownRef} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsOverviewDropdownOpen((prev) => !prev)}
                  title="CEO View: Filter Order Management by employee"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: selectedOverviewEmployee !== 'all' ? '1px solid #86efac' : '1px solid #cbd5e1',
                    background: selectedOverviewEmployee !== 'all' ? '#f0fdf4' : '#ffffff',
                    color: selectedOverviewEmployee !== 'all' ? '#166534' : '#1e293b',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    minWidth: '185px',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', overflow: 'hidden' }}>
                    <Users size={14} color={selectedOverviewEmployee !== 'all' ? '#15803d' : '#4338ca'} />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '145px' }}>
                      {selectedOverviewEmployee === 'all' ? 'Company Overview (All Staff)' : selectedOverviewEmployee}
                    </span>
                  </span>
                  <ChevronDown size={14} style={{ transform: isOverviewDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
                </button>

                {selectedOverviewEmployee !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedOverviewEmployee('all');
                      setIsOverviewDropdownOpen(false);
                      setOverviewDropdownSearch('');
                    }}
                    title="Reset to All Staff"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={14} />
                  </button>
                )}

                {isOverviewDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      right: 0,
                      width: '270px',
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
                      zIndex: 100,
                      overflow: 'hidden',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', background: '#f8fafc', borderBottom: '1px solid #f1f5f9' }}>
                      <Search size={13} color="#94a3b8" />
                      <input
                        type="text"
                        placeholder="Search employee..."
                        value={overviewDropdownSearch}
                        onChange={(e) => setOverviewDropdownSearch(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '12.5px', color: '#1e293b' }}
                      />
                    </div>
                    <div style={{ maxHeight: '230px', overflowY: 'auto', padding: '5px' }}>
                      <div
                        onClick={() => {
                          setSelectedOverviewEmployee('all');
                          setIsOverviewDropdownOpen(false);
                          setOverviewDropdownSearch('');
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          background: selectedOverviewEmployee === 'all' ? '#eff6ff' : 'transparent',
                          fontSize: '13px',
                          fontWeight: 600,
                          color: selectedOverviewEmployee === 'all' ? '#1d4ed8' : '#1e293b',
                        }}
                      >
                        <span>Company Overview (All Staff)</span>
                        {selectedOverviewEmployee === 'all' && <Check size={14} color="#2563eb" />}
                      </div>
                      {filteredOverviewEmployees.map((empName) => {
                        const isSel = selectedOverviewEmployee.toLowerCase() === String(empName).toLowerCase();
                        return (
                          <div
                            key={empName}
                            onClick={() => {
                              setSelectedOverviewEmployee(empName);
                              setIsOverviewDropdownOpen(false);
                              setOverviewDropdownSearch('');
                            }}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '8px 10px',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              background: isSel ? '#f0fdf4' : 'transparent',
                              fontSize: '13px',
                              fontWeight: isSel ? 600 : 500,
                              color: isSel ? '#15803d' : '#334155',
                            }}
                          >
                            <span>{empName}</span>
                            {isSel && <Check size={14} color="#16a34a" />}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
            {(location.pathname === '/order/create-lead' || location.pathname === '/order/leads') && (
              <button
                type="button"
                onClick={handleOpenCreateLead}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 16px',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
                  transition: 'background-color 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
                onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563eb')}
              >
                <Plus size={16} /> Create Lead
              </button>
            )}

            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={15} color="#64748b" style={{ position: 'absolute', left: '10px', pointerEvents: 'none' }} />
              <input
                type="text"
                placeholder="Search Order ID, company..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                style={{
                  padding: '7px 12px 7px 32px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '13px',
                  width: '220px',
                  outline: 'none',
                  background: '#ffffff',
                  color: '#1e293b',
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowColumnSettings((prev) => !prev)}
              title="Customize Table Columns"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: showColumnSettings ? '#eff6ff' : '#ffffff',
                color: showColumnSettings ? '#2563eb' : '#475569',
                cursor: 'pointer',
              }}
            >
              <Settings size={16} />
            </button>

            {showColumnSettings && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  width: '240px',
                  maxHeight: '340px',
                  overflowY: 'auto',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                  padding: '10px 12px',
                  zIndex: 50,
                }}
              >
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '8px', paddingBottom: '6px', borderBottom: '1px solid #f1f5f9' }}>
                  Show / Hide Columns
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {ALL_TABLE_COLUMNS.map((col) => (
                    <label
                      key={col.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '12.5px',
                        color: '#334155',
                        cursor: 'pointer',
                        userSelect: 'none',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(visibleColumns[col.key])}
                        onChange={() =>
                          setVisibleColumns((prev) => ({
                            ...prev,
                            [col.key]: !prev[col.key],
                          }))
                        }
                        style={{ width: '14px', height: '14px', accentColor: '#2563eb', cursor: 'pointer', margin: 0 }}
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {loadingLeads && leadsList.length === 0 ? (
          <div className="chart-body centered empty-chart" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <Clock size={28} color="#94a3b8" style={{ animation: 'spin 1.5s linear infinite' }} />
            <p style={{ color: '#64748b', fontSize: '14px', margin: 0 }}>
              Loading orders...
            </p>
          </div>
        ) : matchingLeads.length === 0 ? (
          <div className="chart-body centered empty-chart" style={{ flex: 1, padding: '48px 24px', textAlign: 'center' }}>
            <p style={{ color: '#64748b', fontSize: '15px', margin: '0 auto', maxWidth: '520px' }}>
              {isStagingRoomListView && statusParam === 'warning'
                ? 'All clear! There are currently no orders in the 5–7 day warning window. (All staging orders are either on track or past 7 days limit).'
                : isStagingRoomListView && statusParam === 'return'
                  ? 'All clear! No orders have exceeded the 7-day staging limit.'
                  : isStagingRoomListView && statusParam === 'normal'
                    ? 'No normal orders found in staging room.'
                    : `No data available for ${location.pathname === '/order/create-lead' ? 'Leads' : (currentSection || 'Order Management')} yet.`}
            </p>
          </div>
        ) : (
          <div style={{ padding: '16px 20px', overflowX: 'auto', flex: 1 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>
                  {visibleColumns.orderId && <th style={{ padding: '10px 12px' }}>Order ID</th>}
                  {isCoordTotalListView && <th style={{ padding: '10px 12px' }}>Handover Step</th>}
                  {visibleColumns.companyName && <th style={{ padding: '10px 12px' }}>Company</th>}
                  {visibleColumns.employeeName && <th style={{ padding: '10px 12px' }}>Employee</th>}
                  {visibleColumns.phoneNumber && <th style={{ padding: '10px 12px' }}>Phone</th>}
                  {visibleColumns.orderStage && <th style={{ padding: '10px 12px' }}>Stage</th>}
                  {visibleColumns.subStage && <th style={{ padding: '10px 12px' }}>Sub Stage</th>}
                  {isStagingRoomListView && visibleColumns.daysInStaging && <th style={{ padding: '10px 12px' }}>Days in Staging</th>}
                  {isStagingRoomListView && visibleColumns.stagingAlert && <th style={{ padding: '10px 12px' }}>Rerack SLA Alert</th>}
                  {!isReadyToPickListView && visibleColumns.stageStatus && <th style={{ padding: '10px 12px' }}>Stage Status</th>}
                  {!isPrintingListView && visibleColumns.totalQuantity && <th style={{ padding: '10px 12px' }}>Quantity</th>}
                  {!isPrintingListView && !isReadyToPickListView && !isStagingRoomListView && !isCustomerApprovalListView && visibleColumns.clearanceStatus && <th style={{ padding: '10px 12px' }}>Clearance Status</th>}
                  {isAllOrdersListView && visibleColumns.createdOn && <th style={{ padding: '10px 12px' }}>Created On</th>}
                  {visibleColumns.query && <th style={{ padding: '10px 12px' }}>Query</th>}
                  {visibleColumns.clientName && <th style={{ padding: '10px 12px' }}>Client Name</th>}
                  {visibleColumns.companyAddress && <th style={{ padding: '10px 12px' }}>Company Address</th>}
                  {visibleColumns.state && <th style={{ padding: '10px 12px' }}>State</th>}
                  {visibleColumns.pincode && <th style={{ padding: '10px 12px' }}>Pincode</th>}
                  {visibleColumns.source && <th style={{ padding: '10px 12px' }}>Source</th>}
                  {visibleColumns.repeatedOrder && <th style={{ padding: '10px 12px' }}>Repeated Order</th>}
                  {visibleColumns.additionalNote && <th style={{ padding: '10px 12px' }}>Additional Note</th>}
                  {visibleColumns.logoName && <th style={{ padding: '10px 12px' }}>Logo Name</th>}
                  {visibleColumns.totalAmount && <th style={{ padding: '10px 12px' }}>Total Amount</th>}
                  {visibleColumns.gst && <th style={{ padding: '10px 12px' }}>GST (%)</th>}
                  {visibleColumns.netAmount && <th style={{ padding: '10px 12px' }}>Net Amount</th>}
                  {visibleColumns.advanceAmount && <th style={{ padding: '10px 12px' }}>Advance Amount</th>}
                  {visibleColumns.pendingAmount && <th style={{ padding: '10px 12px' }}>Pending Amount</th>}
                  {visibleColumns.urgency && <th style={{ padding: '10px 12px' }}>Urgency</th>}
                  {visibleColumns.deliveryDate && <th style={{ padding: '10px 12px' }}>Delivery Date</th>}
                  {visibleColumns.modeOfDelivery && <th style={{ padding: '10px 12px' }}>Mode of Delivery</th>}
                  {visibleColumns.items && <th style={{ padding: '10px 12px' }}>Add Items</th>}
                </tr>
              </thead>
              <tbody>
                {matchingLeads.map((item, itemIdx) => {
                  const stageInfo = getLeadStageInfo(item, currentStage, currentSubStage, currentWorkflow);
                  return (
                    <tr
                      key={item._coordQueueKey ? `${item._id}-${item._coordQueueKey}` : (item._id || item.orderId || `order-row-${itemIdx}`)}
                      id={`order-row-${item.orderId || item._id}`}
                      onClick={() => {
                        if (isCoordTotalListView && item._coordUrl) {
                          navigate(item._coordUrl);
                          return;
                        }
                        const editParam = (isLeadManager || currentSubStage === 'completed-orders') ? 'false' : 'true';
                        navigate(`/order/create-lead?id=${item._id}&edit=${editParam}&from=${encodeURIComponent(location.pathname)}&stage=${encodeURIComponent(item.orderStage || 'sample')}`);
                      }}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                        whiteSpace: 'nowrap',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                      title="Click to open order lead"
                    >
                      {visibleColumns.orderId && (
                        <td style={{ padding: '12px', fontWeight: 600, color: '#1e293b' }}>
                          {item.orderId || (item._id ? `ORD-${String(item._id).slice(-5).toUpperCase()}` : '—')}
                        </td>
                      )}
                      {isCoordTotalListView && (
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            background: '#f3e8ff',
                            color: '#7e22ce',
                            border: '1px solid #d8b4fe',
                            fontSize: '12px',
                            fontWeight: 600,
                          }}>
                            {item._coordQueueLabel}
                          </span>
                        </td>
                      )}
                      {visibleColumns.companyName && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.companyName || '—'}
                        </td>
                      )}
                      {visibleColumns.employeeName && (
                        <td style={{ padding: '12px', color: '#64748b' }}>
                          <div>{item.employeeName || 'Sales Executive'}</div>
                          {item.backupEmployee && (
                            <div style={{ fontSize: '11px', color: '#4f46e5', marginTop: '2px', fontWeight: 500 }}>
                              Backup: {item.backupEmployee}
                            </div>
                          )}
                        </td>
                      )}
                      {visibleColumns.phoneNumber && (
                        <td style={{ padding: '12px', color: '#64748b' }}>
                          {item.phoneNumber || '—'}
                        </td>
                      )}
                      {visibleColumns.orderStage && (
                        <td style={{ padding: '12px' }}>
                          <span style={{ color: '#334155', textTransform: 'capitalize', fontSize: '13px' }}>
                            {(item.query || '').toLowerCase() === 'lead' ? 'Lead' : (item.orderStage || 'Sample')}
                          </span>
                        </td>
                      )}
                      {visibleColumns.subStage && (
                        <td style={{ padding: '12px' }}>
                          <span style={{ color: '#334155', textTransform: 'capitalize', fontSize: '13px' }}>
                            {(item.subStage === 'new' || (item.query || '').toLowerCase() === 'lead' ? 'Leads' : ((item.subStage || 'order').toLowerCase() === 'order' ? 'Review' : item.subStage)).replace(/-/g, ' ')}
                          </span>
                        </td>
                      )}
                      {isStagingRoomListView && visibleColumns.daysInStaging && (
                        <td style={{ padding: '12px', fontWeight: 600, color: '#1e293b' }}>
                          {(() => {
                            const now = new Date().getTime();
                            const dStr = item.stagingEnteredAt || item.updatedAt || item.createdAt || item.date;
                            const orderDate = dStr ? new Date(dStr).getTime() : now;
                            const daysPassed = Math.max(0, Math.floor((now - orderDate) / (1000 * 60 * 60 * 24)));
                            return `${daysPassed} day${daysPassed === 1 ? '' : 's'}`;
                          })()}
                        </td>
                      )}
                      {isStagingRoomListView && visibleColumns.stagingAlert && (
                        <td style={{ padding: '12px' }}>
                          {(() => {
                            const now = new Date().getTime();
                            const dStr = item.stagingEnteredAt || item.updatedAt || item.createdAt || item.date;
                            const orderDate = dStr ? new Date(dStr).getTime() : now;
                            const daysPassed = Math.max(0, Math.floor((now - orderDate) / (1000 * 60 * 60 * 24)));
                            if (daysPassed > 7) {
                              return (
                                <span style={{ background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
                                  RERACK (&gt; 7d)
                                </span>
                              );
                            } else if (daysPassed > 5) {
                              return (
                                <span style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
                                  WARNING (&gt; 5d)
                                </span>
                              );
                            }
                            return (
                              <span style={{ background: '#f0fdf4', color: '#166534', border: '1px solid #bbf7d0', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700 }}>
                                ON TRACK (≤ 5d)
                              </span>
                            );
                          })()}
                        </td>
                      )}
                      {!isReadyToPickListView && visibleColumns.stageStatus && (
                        <td style={{ padding: '12px' }}>
                          {(() => {
                            const isLeadRow = (item.query || '').toLowerCase().trim() === 'lead';
                            const isDraftRow = item.approvalStatus === 'Draft' || item.leadApproval?.status === 'Draft' || item.isDraft === true;
                            const isReferred = item.leadApproval?.status === 'Referred Back' || item.approvalStatus === 'Referred Back';
                            const isApproved = !isReferred && stageInfo.status === 'approved';
                            const displayStatus = isReferred
                              ? 'Referred Back'
                              : (stageInfo.isCompleted && (currentSubStage === 'completed-orders' || currentWorkflow === 'embroidery'))
                                ? 'Completed'
                                : isApproved
                                  ? 'Approved'
                                : (isDraftRow || (isLeadRow && item.approvalStatus === 'Lead' && item.isDraft))
                                  ? 'Draft'
                                  : isLeadRow
                                    ? 'Lead'
                                    : (stageInfo.status === 'pending' || currentSubStage === 'order' || currentSubStage === 'new' || currentSubStage === 'leads')
                                      ? 'Pending'
                                      : 'In Progress';
                            return (
                              <span
                                style={{
                                  color: isReferred ? '#dc2626' : isApproved ? '#059669' : displayStatus === 'Draft' ? '#4f46e5' : displayStatus === 'Lead' ? '#2563eb' : '#d97706',
                                  fontWeight: 600,
                                  fontSize: '13px',
                                }}
                              >
                                {displayStatus}
                              </span>
                            );
                          })()}
                        </td>
                      )}
                      {!isPrintingListView && visibleColumns.totalQuantity && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.totalQuantity ? `${item.totalQuantity} pcs` : '—'}
                        </td>
                      )}
                      {!isPrintingListView && !isReadyToPickListView && !isStagingRoomListView && !isCustomerApprovalListView && visibleColumns.clearanceStatus && (
                        <td style={{ padding: '12px' }}>
                          {(() => {
                            const isLeadRow = (item.query || '').toLowerCase().trim() === 'lead';
                            const isDraftRow = item.approvalStatus === 'Draft' || item.leadApproval?.status === 'Draft' || item.isDraft === true;
                            const status =
                              (item.leadApproval?.status === 'Approved' || item.approvalStatus === 'Approved')
                                ? 'Approved'
                                : (item.leadApproval?.status === 'Referred Back' || item.approvalStatus === 'Referred Back')
                                  ? 'Referred Back'
                                  : isDraftRow
                                    ? 'Draft'
                                    : isLeadRow
                                      ? 'Lead'
                                      : 'Pending';
                            return (
                              <span
                                style={{
                                  color: status === 'Approved' ? '#059669' : status === 'Referred Back' ? '#dc2626' : status === 'Draft' ? '#4f46e5' : status === 'Lead' ? '#2563eb' : '#d97706',
                                  fontWeight: 600,
                                  fontSize: '13px',
                                }}
                              >
                                {status}
                              </span>
                            );
                          })()}
                        </td>
                      )}
                      {isAllOrdersListView && visibleColumns.createdOn && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {formatOrderCreatedOn(item)}
                        </td>
                      )}
                      {visibleColumns.query && (
                        <td style={{ padding: '12px', color: '#475569', textTransform: 'capitalize' }}>
                          {item.query || 'lead'}
                        </td>
                      )}
                      {visibleColumns.clientName && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.clientName || '—'}
                        </td>
                      )}
                      {visibleColumns.companyAddress && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.companyAddress || '—'}
                        </td>
                      )}
                      {visibleColumns.state && (
                        <td style={{ padding: '12px', color: '#475569', textTransform: 'uppercase' }}>
                          {item.state ? String(item.state).toUpperCase() : '—'}
                        </td>
                      )}
                      {visibleColumns.pincode && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.pincode || '—'}
                        </td>
                      )}
                      {visibleColumns.source && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.source ? item.source.charAt(0).toUpperCase() + item.source.slice(1) : '—'}
                        </td>
                      )}
                      {visibleColumns.repeatedOrder && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.repeatedOrder || 'No'}
                        </td>
                      )}
                      {visibleColumns.additionalNote && (
                        <td style={{ padding: '12px', color: '#475569', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {item.additionalNote || '—'}
                        </td>
                      )}
                      {visibleColumns.logoName && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.logoName || '—'}
                        </td>
                      )}
                      {visibleColumns.totalAmount && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.totalAmount ? `₹${item.totalAmount}` : '—'}
                        </td>
                      )}
                      {visibleColumns.gst && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.gst ? `${item.gst}%` : '—'}
                        </td>
                      )}
                      {visibleColumns.netAmount && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.netAmount ? `₹${item.netAmount}` : '—'}
                        </td>
                      )}
                      {visibleColumns.advanceAmount && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.advanceAmount ? `₹${item.advanceAmount}` : '—'}
                        </td>
                      )}
                      {visibleColumns.pendingAmount && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.pendingAmount !== undefined && item.pendingAmount !== '' ? `₹${item.pendingAmount}` : '—'}
                        </td>
                      )}
                      {visibleColumns.urgency && (
                        <td style={{ padding: '12px', color: '#475569', textTransform: 'capitalize' }}>
                          {item.urgency || '—'}
                        </td>
                      )}
                      {visibleColumns.deliveryDate && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {item.deliveryDate ? (item.deliveryDate.includes('T') ? item.deliveryDate.split('T')[0] : item.deliveryDate) : '—'}
                        </td>
                      )}
                      {visibleColumns.modeOfDelivery && (
                        <td style={{ padding: '12px', color: '#475569', textTransform: 'capitalize' }}>
                          {item.modeOfDelivery || '—'}
                        </td>
                      )}
                      {visibleColumns.items && (
                        <td style={{ padding: '12px', color: '#475569' }}>
                          {Array.isArray(item.items) && item.items.length > 0
                            ? item.items.map((it) => `${it.item || it.enterItem || 'Item'} (${it.quantity || 0})`).join(', ')
                            : '—'}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}

export default OrderManagement;

