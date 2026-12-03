interface FieldErrorProps {
  message?: string;
}

const FieldError = ({ message }: FieldErrorProps) => {
  if (!message) return null;
  return <p className="text-sm text-red-600">{message}</p>;
};

export default FieldError;
