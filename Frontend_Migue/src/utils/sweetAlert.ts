import Swal from 'sweetalert2';

const defaultConfig = {
  confirmButtonColor: '#3b82f6',
  cancelButtonColor: '#ef4444',
  confirmButtonText: 'Aceptar',
  cancelButtonText: 'Cancelar',
};

export const showSuccess = async (message: string, title: string = '¡Éxito!') => {
  return await Swal.fire({
    icon: 'success',
    title,
    text: message,
    ...defaultConfig,
  });
};

export const showError = async (message: string, title: string = 'Error') => {
  return await Swal.fire({
    icon: 'error',
    title,
    text: message,
    ...defaultConfig,
  });
};

export const showWarning = async (message: string, title: string = 'Advertencia') => {
  return await Swal.fire({
    icon: 'warning',
    title,
    text: message,
    ...defaultConfig,
  });
};

export const showInfo = async (message: string, title: string = 'Información') => {
  return await Swal.fire({
    icon: 'info',
    title,
    text: message,
    ...defaultConfig,
  });
};

export const showConfirm = async (
  message: string,
  title: string = '¿Estás seguro?',
  confirmText: string = 'Sí',
  cancelText: string = 'No'
): Promise<boolean> => {
  const result = await Swal.fire({
    icon: 'question',
    title,
    text: message,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    ...defaultConfig,
  });
  return result.isConfirmed;
};

export const showPrompt = async (
  message: string,
  title: string = 'Ingresa un valor',
  inputPlaceholder: string = '',
  inputValue: string = ''
): Promise<string | null> => {
  const result = await Swal.fire({
    title,
    text: message,
    input: 'text',
    inputPlaceholder,
    inputValue,
    showCancelButton: true,
    confirmButtonText: 'Aceptar',
    cancelButtonText: 'Cancelar',
    ...defaultConfig,
    inputValidator: (value) => {
      if (!value) {
        return 'Este campo no puede estar vacío';
      }
      return null;
    },
  });

  return result.isConfirmed ? result.value : null;
};

export const showPasswordPrompt = async (
  message: string = 'Ingresa la contraseña',
  title: string = 'Autorización requerida'
): Promise<string | null> => {
  const result = await Swal.fire({
    title,
    text: message,
    input: 'password',
    inputPlaceholder: 'Contraseña',
    showCancelButton: true,
    confirmButtonText: 'Autorizar',
    cancelButtonText: 'Cancelar',
    ...defaultConfig,
    inputValidator: (value) => {
      if (!value) {
        return 'Debes ingresar una contraseña';
      }
      return null;
    },
  });

  return result.isConfirmed ? result.value : null;
};

export const showOptionDialog = async (
  title: string,
  message: string,
  option1Text: string,
  option2Text: string,
  option1Value: string,
  option2Value: string
): Promise<string | null> => {
  const result = await Swal.fire({
    title,
    text: message,
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: option1Text,
    denyButtonText: option2Text,
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#3b82f6',
    denyButtonColor: '#10b981',
    cancelButtonColor: '#ef4444',
    icon: 'question',
  });

  if (result.isConfirmed) {
    return option1Value;
  } else if (result.isDenied) {
    return option2Value;
  } else {
    return null;
  }
};

export const Toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3000,
  timerProgressBar: true,
  didOpen: (toast) => {
    toast.addEventListener('mouseenter', Swal.stopTimer);
    toast.addEventListener('mouseleave', Swal.resumeTimer);
  },
});

export const showToastSuccess = (message: string) => {
  Toast.fire({
    icon: 'success',
    title: message,
  });
};

export const showToastError = (message: string) => {
  Toast.fire({
    icon: 'error',
    title: message,
  });
};

export const showToastInfo = (message: string) => {
  Toast.fire({
    icon: 'info',
    title: message,
  });
};

export const showToastWarning = (message: string) => {
  Toast.fire({
    icon: 'warning',
    title: message,
  });
};

export default Swal;
