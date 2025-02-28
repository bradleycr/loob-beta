import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import axios from 'axios';

interface ClaimFormData {
  name: string;
  email: string;
  address: string;
}

const ClaimPOAPPage = () => {
  const router = useRouter();
  const { eventId } = router.query;

  const [formData, setFormData] = useState<ClaimFormData>({
    name: '',
    email: '',
    address: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [websocket, setWebsocket] = useState<WebSocket | null>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prevData => ({
      ...prevData,
      [name]: value
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Validate the form data
      if (!formData.name || !formData.email || !formData.address) {
        alert('Please fill in all fields');
        return;
      }

      // Send the form data to the websocket
      if (websocket) {
        websocket.send(JSON.stringify({
          type: 'claim',
          data: {
            eventId,
            ...formData
          }
        }));
      }

      // Optionally, you can also save the claim data to your database
      await axios.post('/api/poap/claims', {
        eventId,
        ...formData
      });

      alert('Claim submitted successfully!');
      router.push('/');
    } catch (error) {
      console.error('Error submitting claim:', error);
      alert('An error occurred. Please try again.');
    }

    setIsSubmitting(false);
  };

  // Connect to the websocket when the component mounts
  useEffect(() => {
    const connectWebsocket = () => {
      const ws = new WebSocket('wss://your-websocket-url');

      ws.onopen = () => {
        console.log('Websocket connected');
      };

      ws.onclose = () => {
        console.log('Websocket disconnected');
        setWebsocket(null);
      };

      setWebsocket(ws);
    };

    connectWebsocket();

    return () => {
      if (websocket) {
        websocket.close();
      }
    };
  }, []);

  return (
    <div className="container mx-auto">
      <h1 className="text-2xl font-bold mb-4">Claim Your POAP</h1>
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label htmlFor="name" className="block mb-1">
            Name
          </label>
          <input
            type="text"
            id="name"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            className="w-full px-3 py-2 border rounded"
            required
          />
        </div>
        <div className="mb-4">
          <label htmlFor="email" className="block mb-1">
            Email
          </label>
          <input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleInputChange}
            className="w-full px-3 py-2 border rounded"
            required
          />
        </div>
        <div className="mb-4">
          <label htmlFor="address" className="block mb-1">
            Ethereum Address
          </label>
          <input
            type="text"
            id="address"
            name="address"
            value={formData.address}
            onChange={handleInputChange}
            className="w-full px-3 py-2 border rounded"
            required
          />
        </div>
        <button
          type="submit"
          disabled={isSubmitting}
          className="px-4 py-2 font-bold text-white bg-blue-500 rounded hover:bg-blue-700"
        >
          {isSubmitting ? 'Submitting...' : 'Submit'}
        </button>
      </form>
    </div>
  );
};

export default ClaimPOAPPage; 