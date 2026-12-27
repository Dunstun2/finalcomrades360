import React, { useState, useCallback } from 'react';
import AlertDialog from '@/shared/components/AlertDialog';

/**
 * Custom hook for managing alert dialogs
 * Replacement for browser alert()
 * 
 * @returns {Object} Alert state, functions, and bound AlertDialog component
 */
export const useAlert = () => {
    const [alertState, setAlertState] = useState({
        isOpen: false,
        title: '',
        message: '',
        type: 'info',
        confirmText: 'OK',
        onConfirm: null
    });

    const showAlert = useCallback((message, type = 'info', title = '', options = {}) => {
        setAlertState({
            isOpen: true,
            title: title || (
                type === 'success' ? 'Success' :
                type === 'error' ? 'Error' :
                type === 'warning' ? 'Warning' :
                'Information'
            ),
            message,
            type,
            confirmText: options?.confirmText || 'OK',
            onConfirm: typeof options?.onConfirm === 'function' ? options.onConfirm : null
        });
    }, []);

    const closeAlert = useCallback(() => {
        setAlertState({
            isOpen: false,
            title: '',
            message: '',
            type: 'info',
            confirmText: 'OK',
            onConfirm: null
        });
    }, []);

    const BoundAlertDialog = useCallback((props) => {
        return React.createElement(AlertDialog, {
            isOpen: alertState.isOpen,
            onClose: closeAlert,
            title: alertState.title,
            message: alertState.message,
            type: alertState.type,
            confirmText: alertState.confirmText,
            onConfirm: alertState.onConfirm,
            ...props
        });
    }, [alertState, closeAlert]);

    return {
        alertState,
        showAlert,
        closeAlert,
        AlertDialog: BoundAlertDialog
    };
};

export default useAlert;
